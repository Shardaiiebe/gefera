import { describe, expect, it } from 'vitest';
import { newCampaign, type Campaign } from './campaign';
import { parseCharacterFile, serializeCharacterFile, type CharacterFile } from './characterFile';
import type { Companion } from './companion';
import { freePackName, missingPacks, planImport, remapIds, type ImportDevice, type ImportPlan } from './characterImport';
import { parseName } from './name';
import { FEATS_RULE_ID, HOMEBREW_PACKS_MAX, PACK_LIMITS, SRD_PACK_ID } from './pack';
import { EMBER_PACK_ID, emberCloak, emberWand, FILE_IDS, testCharacterFile } from './testCharacterFile';
import { testHomebrewPack } from './testPacks';

const TARGET = 'd0a80000-0000-4000-8000-000000000001';
const BOOK_TWO = 'test-book-two';
const BOOK_ONE = 'test-book-one';
const BOOK_ONE_RULE = `${BOOK_ONE}:rule:optional-features`;
const BOOK_TWO_RULE = `${BOOK_TWO}:rule:encounters`;

function campaignName(input: string) {
  const result = parseName(input);
  if (!result.ok) {
    throw new Error(input);
  }
  return result.name;
}

const saltRoad: Campaign = newCampaign({ id: TARGET, name: campaignName('The Salt Road'), now: 1, installedPackIds: [] });

function device(patch: Partial<ImportDevice> = {}): ImportDevice {
  return {
    campaign: saltRoad,
    characterNames: [],
    installedPacks: [],
    homebrewPacks: [],
    homebrewEntryIds: new Set(),
    ...patch,
  };
}

function counter(start = 100) {
  let next = start;
  return () => {
    next += 1;
    return `e0a80000-0000-4000-8000-${String(next).padStart(12, '0')}`;
  };
}

function planned(file: CharacterFile = testCharacterFile(), on: ImportDevice = device(), newId = counter()) {
  const plan = planImport(file, on, newId, 50);
  if (!plan.ok) {
    throw new Error(`The import was refused: ${plan.reason}.`);
  }
  return plan;
}

const oldIds = [
  FILE_IDS.hero,
  FILE_IDS.wand,
  FILE_IDS.cloak,
  FILE_IDS.backpack,
  FILE_IDS.rope,
  FILE_IDS.heroNote,
  FILE_IDS.wandNote,
  FILE_IDS.shadow,
  FILE_IDS.wolf,
];

function shared(plan: Extract<ImportPlan, { ok: true }>) {
  const { character, items, notes, companions } = plan.records;
  return [character.id, ...[...items, ...notes, ...companions].map((record) => record.id)];
}

describe('the test character file', () => {
  it('is a file Gefera reads', () => {
    const file = testCharacterFile();
    expect(parseCharacterFile(serializeCharacterFile(file, file.exportedAt))).toEqual({ ok: true, file });
  });
});

describe('remapIds', () => {
  it('replaces a mapped id in values, inside strings and in keys, and leaves the rest', () => {
    const ids = new Map([[FILE_IDS.wand, FILE_IDS.rope]]);
    const value = {
      id: FILE_IDS.wand,
      list: [`item:${FILE_IDS.wand}#daily`, FILE_IDS.cloak, 3, null, true],
      keyed: { [`item:${FILE_IDS.wand}`]: { deeper: FILE_IDS.wand } },
    };
    expect(remapIds(value, ids)).toEqual({
      id: FILE_IDS.rope,
      list: [`item:${FILE_IDS.rope}#daily`, FILE_IDS.cloak, 3, null, true],
      keyed: { [`item:${FILE_IDS.rope}`]: { deeper: FILE_IDS.rope } },
    });
  });
});

describe('freePackName', () => {
  it('keeps a free name', () => {
    expect(freePackName('Ember Brew', ['Other Brew'])).toBe('Ember Brew');
  });

  it('numbers a taken name, ignoring case', () => {
    expect(freePackName('Ember Brew', ['ember brew'])).toBe('Ember Brew 2');
    expect(freePackName('Ember Brew', ['Ember Brew', 'Ember Brew 2'])).toBe('Ember Brew 3');
  });

  it('cuts the name to fit the limit', () => {
    const long = 'E'.repeat(PACK_LIMITS.nameMaxLength);
    const free = freePackName(long, [long]);
    expect(free).toBe(`${'E'.repeat(PACK_LIMITS.nameMaxLength - 2)} 2`);
    expect(free).toHaveLength(PACK_LIMITS.nameMaxLength);
  });
});

describe('missingPacks', () => {
  const file = {
    packs: [
      { id: SRD_PACK_ID, name: 'SRD 5.1', version: 3 },
      { id: BOOK_ONE, name: 'Test Book One', version: 2 },
      { id: BOOK_TWO, name: 'Test Book Two', version: 4 },
    ],
    rules: [
      { id: FEATS_RULE_ID, name: 'Feats' },
      { id: BOOK_ONE_RULE, name: 'Optional class features' },
      { id: BOOK_TWO_RULE, name: 'Random encounters' },
    ],
  };

  it('names packs the device lacks, packs and rules off in the campaign, never the core rules', () => {
    const installed = [{ id: BOOK_TWO, name: 'Test Book 2' }];
    expect(missingPacks(file, installed, { packIds: [], optionalRules: [] })).toEqual({
      lacking: [file.packs[1]],
      off: [{ id: BOOK_TWO, name: 'Test Book 2' }],
      rulesOff: [file.rules[0], file.rules[2]],
    });
  });

  it('names nothing when every pack and rule is on, an older installed version included', () => {
    const installed = [
      { id: BOOK_ONE, name: 'Test Book One', version: 1 },
      { id: BOOK_TWO, name: 'Test Book Two', version: 1 },
    ];
    const campaign = { packIds: [BOOK_ONE, BOOK_TWO], optionalRules: [FEATS_RULE_ID, BOOK_ONE_RULE, BOOK_TWO_RULE] };
    expect(missingPacks(file, installed, campaign)).toEqual({ lacking: [], off: [], rulesOff: [] });
  });
});

describe('planImport', () => {
  it('gives every record a new id and leaves no old id anywhere', () => {
    const plan = planned();
    const text = JSON.stringify(plan.records);
    for (const id of oldIds) {
      expect(text).not.toContain(id);
    }
    expect(text).not.toContain(FILE_IDS.campaign);
  });

  it('keeps every link between the records', () => {
    const { character, items, notes } = planned().records;
    const [wand, cloak, backpack, rope] = items;
    if (wand === undefined || cloak === undefined || backpack === undefined || rope === undefined) {
      throw new Error('Four items come in.');
    }
    const wingsKey = `item:${cloak.id}#wings`;
    expect(character.resources.map((resource) => [resource.id, resource.source])).toEqual([[`item:${wand.id}`, `item:${wand.id}`]]);
    expect(character.states).toEqual([wingsKey]);
    expect(character.statePicks).toEqual({ [wingsKey]: 'fly' });
    expect(character.overrides.resources).toEqual({ [`item:${wand.id}`]: 9 });
    expect(character.spells[0]?.source).toBe(`item:${wand.id}#spell:ember-ward`);
    expect([wand, cloak, backpack].map((item) => item.holder)).toEqual(Array(3).fill({ kind: 'character', id: character.id }));
    expect(rope.holder).toEqual({ kind: 'container', id: backpack.id });
    expect(notes.map((note) => note.about)).toEqual([
      { kind: 'character', id: character.id },
      { kind: 'item', id: wand.id },
    ]);
  });

  it('gives the companions new ids, their owner and the cloak in their grant and state, and keeps the rest', () => {
    const file = testCharacterFile();
    const { character, items, companions } = planned(file).records;
    const cloak = items[1];
    if (cloak === undefined) {
      throw new Error('The cloak comes in.');
    }
    expect(companions.map((companion) => [companion.characterId, companion.campaignId, companion.grant, companion.state])).toEqual([
      [character.id, TARGET, `item:${cloak.id}#shadow`, `item:${cloak.id}#wings`],
      [character.id, TARGET, null, null],
    ]);
    expect(character.states).toEqual([`item:${cloak.id}#wings`]);
    expect(companions.map((companion) => companion.id)).not.toContain(FILE_IDS.shadow);
    const kept = (companion: Companion) => [companion.hitPoints, companion.setAside, companion.createdAt, companion.updatedAt, companion.creature, companion.libraryRef];
    expect(companions.map(kept)).toEqual(file.companions.map(kept));
  });

  it('leaves homebrew, spell and spell-set ids as they are', () => {
    const file = testCharacterFile();
    const { character, items, homebrew, homebrewPacks } = planned(file).records;
    expect(character.spells.map((spell) => [spell.id, spell.libraryRef])).toEqual(
      file.character.spells.map((spell) => [spell.id, spell.libraryRef]),
    );
    expect(character.spellSets).toEqual(file.character.spellSets);
    expect(items.map((item) => item.libraryRef)).toEqual(file.items.map((item) => item.libraryRef));
    expect(homebrew).toEqual(file.homebrew);
    expect(homebrewPacks).toEqual(file.homebrewPacks);
  });

  it('puts everything in the target campaign, the character created now and active, the rest as it was', () => {
    const file = testCharacterFile();
    const { character, items, notes } = planned(file).records;
    expect(character).toMatchObject({ campaignId: TARGET, archived: false, createdAt: 50, updatedAt: 50, lastLevelUp: null });
    expect(items.map((item) => [item.campaignId, item.createdAt, item.updatedAt, item.chargesUsed, item.attuned])).toEqual(
      file.items.map((item) => [TARGET, item.createdAt, item.updatedAt, item.chargesUsed, item.attuned]),
    );
    expect(notes.map((note) => [note.campaignId, note.createdAt, note.text])).toEqual(
      file.notes.map((note) => [TARGET, note.createdAt, note.text]),
    );
  });

  it('gives two characters with no shared ids when the same file is planned twice', () => {
    const newId = counter();
    const first = shared(planned(testCharacterFile(), device(), newId));
    const second = shared(planned(testCharacterFile(), device(), newId));
    expect(new Set([...first, ...second]).size).toBe(first.length + second.length);
  });

  it('adds a new homebrew pack with its entries, named in the switches to turn on', () => {
    const plan = planned();
    expect(plan.records.homebrewPacks).toEqual([testHomebrewPack(EMBER_PACK_ID, 'Ember Brew')]);
    expect(plan.facts).toEqual({
      name: 'Veylan',
      campaignName: 'The Salt Road',
      items: 4,
      notes: 2,
      companions: 2,
      newPacks: [{ name: 'Ember Brew', entries: 2 }],
      addedTo: [],
      keptEntries: 0,
      lacking: [],
      switchOn: ['Ember Brew'],
      nameTaken: false,
    });
  });

  it('renames a new pack whose name is taken', () => {
    const mine = testHomebrewPack('homebrew-mine', 'Ember Brew');
    const plan = planned(testCharacterFile(), device({ homebrewPacks: [mine] }));
    expect(plan.records.homebrewPacks).toEqual([{ ...testHomebrewPack(EMBER_PACK_ID, 'Ember Brew'), name: 'Ember Brew 2' }]);
    expect(plan.facts.newPacks).toEqual([{ name: 'Ember Brew 2', entries: 2 }]);
    expect(plan.facts.switchOn).toEqual(['Ember Brew 2']);
  });

  it('adds only the missing entries to a pack already here, keeping the pack and the entries it has', () => {
    const mine = testHomebrewPack(EMBER_PACK_ID, 'Our Brew', 7);
    const on = device({
      homebrewPacks: [mine],
      homebrewEntryIds: new Set([emberWand.id]),
      campaign: { ...saltRoad, packIds: [EMBER_PACK_ID] },
    });
    const plan = planned(testCharacterFile(), on);
    expect(plan.records.homebrewPacks).toEqual([]);
    expect(plan.records.homebrew).toEqual([emberCloak]);
    expect(plan.facts).toMatchObject({ newPacks: [], addedTo: [{ name: 'Our Brew', entries: 1 }], keptEntries: 1, switchOn: [] });
  });

  it('adds nothing to a pack that has every entry already', () => {
    const on = device({ homebrewPacks: [testHomebrewPack(EMBER_PACK_ID, 'Ember Brew')], homebrewEntryIds: new Set([emberWand.id, emberCloak.id]) });
    const plan = planned(testCharacterFile(), on);
    expect(plan.records.homebrew).toEqual([]);
    expect(plan.facts).toMatchObject({ newPacks: [], addedTo: [], keptEntries: 2, switchOn: ['Ember Brew'] });
  });

  it('refuses when the new packs would pass the pack limit', () => {
    const full = Array.from({ length: HOMEBREW_PACKS_MAX }, (_, index) => testHomebrewPack(`homebrew-${String(index)}`, `Brew ${String(index)}`));
    const plan = planImport(testCharacterFile(), device({ homebrewPacks: full }), counter(), 50);
    expect(plan.ok).toBe(false);
    expect(plan).toMatchObject({ reason: 'packLimit', facts: { newPacks: [{ name: 'Ember Brew', entries: 2 }] } });
    expect(planned(testCharacterFile(), device({ homebrewPacks: full.slice(1) })).ok).toBe(true);
  });

  it('takes no pack-limit room for a pack already here', () => {
    const full = [
      ...Array.from({ length: HOMEBREW_PACKS_MAX - 1 }, (_, index) => testHomebrewPack(`homebrew-${String(index)}`, `Brew ${String(index)}`)),
      testHomebrewPack(EMBER_PACK_ID, 'Ember Brew'),
    ];
    expect(planImport(testCharacterFile(), device({ homebrewPacks: full }), counter(), 50).ok).toBe(true);
  });

  it('flags a character name the campaign already has, ignoring case', () => {
    expect(planned(testCharacterFile(), device({ characterNames: ['Brom', 'veylan'] })).facts.nameTaken).toBe(true);
    expect(planned(testCharacterFile(), device({ characterNames: ['Brom'] })).facts.nameTaken).toBe(false);
  });

  it('names book packs the device lacks and packs and rules the campaign has off', () => {
    const file = testCharacterFile({
      packs: [
        { id: SRD_PACK_ID, name: 'SRD 5.1', version: 3 },
        { id: BOOK_ONE, name: 'Test Book One', version: 1 },
        { id: BOOK_TWO, name: 'Test Book Two', version: 1 },
      ],
      rules: [{ id: BOOK_TWO_RULE, name: 'Random encounters' }],
    });
    const on = device({ installedPacks: [{ id: BOOK_TWO, name: 'Test Book Two' }] });
    expect(planned(file, on).facts).toMatchObject({
      lacking: ['Test Book One'],
      switchOn: ['Test Book Two', 'Ember Brew', 'Random encounters'],
    });
  });
});
