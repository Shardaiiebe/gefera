import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { coreRules } from '@/levelup/testRules';
import { idOf, veylanInput } from '@/print/testInputs';
import { derive } from '@/rules/derive';
import { TEST_FEATS_RULE_ID, TEST_PACK_ID, testName, testRulesPack } from '@/rules/testLibrary';
import type { Campaign } from './campaign';
import { newCharacter, type Build, type BuildClass, type Improvement } from './character';
import { parseCharacterFile, serializeCharacterFile } from './characterFile';
import { characterShareData, packsUsedBy, rulesUsedBy, type ShareSource } from './characterShare';
import { noCoins } from './coins';
import { newCompanion, type Companion } from './companion';
import type { Effect, Requirement, Spellcasting } from './effects';
import { newItem, type Item } from './inventory';
import { libraryOf, slugOfId } from './library';
import { newNote } from './note';
import {
  entryIdPrefix,
  FEATS_RULE_ID,
  homebrewEntryId,
  packHeaderOf,
  packIdOf,
  SRD_PACK_ID,
  type BackgroundEntry,
  type ClassEntry,
  type CreatureEntry,
  type EntryBaseV1,
  type EntryType,
  type FeatEntry,
  type FeatureEntry,
  type HomebrewEntry,
  type ItemEntry,
  type LanguageEntry,
  type LibraryEntry,
  type PackHeader,
  type RaceEntry,
  type SpellEntry,
  type SubclassEntry,
  type SubraceEntry,
  type ToolEntry,
} from './pack';
import { isStorableHomebrewEntry, parsePack } from './packSchema';
import { minimalProgression } from './packUpgrade';
import { homebrewItem, packFilePath, TEST_EXTRAS_PACK_ID, testCreature, testExtrasPack, testHomebrewPack } from './testPacks';

function header(id: string): PackHeader {
  const result = parsePack(readFileSync(packFilePath(id), 'utf8'));
  if (!result.ok) {
    throw new Error(`The ${id} pack is ${result.reason}.`);
  }
  return packHeaderOf(result.pack);
}

const VARIANTS = 'variants-test';
const OPTIONAL_FEATURES = `${VARIANTS}:rule:optional-features`;
const EMBER = 'homebrew-ember';
const OTHER_BREW = 'homebrew-other';

const text = [{ kind: 'paragraph', lead: null, text: 'Made for tests.' }] as const;

function baseOf(packId: string, type: EntryType, slug: string): EntryBaseV1 & { effects: Effect[] } {
  return {
    id: homebrewEntryId(packId, type, slug),
    name: slug,
    edition: '2014',
    source: { book: 'Homebrew', page: null },
    facts: [],
    text: [...text],
    rule: null,
    effects: [],
  };
}

function featureEntry(
  packId: string,
  slug: string,
  owner: FeatureEntry['owner'],
  level: number,
  effects: Effect[] = [],
  parent: string | null = null,
): FeatureEntry {
  return { ...baseOf(packId, 'feature', slug), owner, level, parent, requires: null, effects };
}

function spellEntry(packId: string, slug: string, classes = ['cleric']): SpellEntry {
  return {
    ...baseOf(packId, 'spell', slug),
    level: 1,
    school: 'abjuration',
    castingTime: '1 action',
    range: 'Self',
    duration: '1 minute',
    components: { verbal: true, somatic: false, material: null },
    concentration: false,
    ritual: false,
    classes,
  };
}

function row(packId: string, entry: FeatureEntry | SpellEntry): HomebrewEntry {
  const common = { id: entry.id, packId, createdAt: 1, updatedAt: 2 };
  return 'owner' in entry ? { ...common, type: 'feature', entry } : { ...common, type: 'spell', entry };
}

const stamps = { createdAt: 1, updatedAt: 2 };

function toolRow(packId: string, slug: string): HomebrewEntry {
  const entry: ToolEntry = { ...baseOf(packId, 'tool', slug), category: 'gaming', ability: null, weightHundredths: null, value: null };
  return { id: entry.id, packId, type: 'tool', entry, ...stamps };
}

function languageRow(packId: string, slug: string): HomebrewEntry {
  const entry: LanguageEntry = { ...baseOf(packId, 'language', slug), kind: 'standard', script: null, speakers: '' };
  return { id: entry.id, packId, type: 'language', entry, ...stamps };
}

function itemEntry(packId: string, slug: string, contents: ItemEntry['contents'] = []): ItemEntry {
  return {
    ...baseOf(packId, 'item', slug),
    category: 'weapon',
    weightHundredths: null,
    value: null,
    bundle: 1,
    isContainer: false,
    contentsWeightless: false,
    contents,
    weapon: null,
    armor: null,
    focus: null,
  };
}

function weaponRow(packId: string, slug: string, contents: ItemEntry['contents'] = []): HomebrewEntry {
  const entry = itemEntry(packId, slug, contents);
  return { id: entry.id, packId, type: 'item', entry, ...stamps };
}

function classEntry(packId: string, slug: string, progression: Partial<ClassEntry['progression']> = {}, effects: Effect[] = []): ClassEntry {
  return {
    ...baseOf(packId, 'class', slug),
    hitDie: 'd8',
    subclassTitle: 'Circle',
    progression: { ...minimalProgression(['int', 'wis']), ...progression },
    effects,
  };
}

function classRow(packId: string, slug: string, progression: Partial<ClassEntry['progression']> = {}, effects: Effect[] = []): HomebrewEntry {
  const entry = classEntry(packId, slug, progression, effects);
  return { id: entry.id, packId, type: 'class', entry, ...stamps };
}

function subclassRow(packId: string, slug: string, classSlug: string, spellcasting: Spellcasting | null = null): HomebrewEntry {
  const entry: SubclassEntry = { ...baseOf(packId, 'subclass', slug), class: classSlug, title: slug, spellcasting };
  return { id: entry.id, packId, type: 'subclass', entry, ...stamps };
}

function raceRow(packId: string, slug: string): HomebrewEntry {
  const entry: RaceEntry = { ...baseOf(packId, 'race', slug), size: 'medium' };
  return { id: entry.id, packId, type: 'race', entry, ...stamps };
}

function subraceRow(packId: string, slug: string, parent: SubraceEntry['parent']): HomebrewEntry {
  const entry: SubraceEntry = { ...baseOf(packId, 'subrace', slug), parent, size: null };
  return { id: entry.id, packId, type: 'subrace', entry, ...stamps };
}

function backgroundRow(packId: string, slug: string, startingEquipment: BackgroundEntry['startingEquipment']): HomebrewEntry {
  const entry: BackgroundEntry = { ...baseOf(packId, 'background', slug), startingEquipment, startingCoins: noCoins() };
  return { id: entry.id, packId, type: 'background', entry, ...stamps };
}

function featRow(packId: string, slug: string, requires: Requirement): HomebrewEntry {
  const entry: FeatEntry = { ...baseOf(packId, 'feat', slug), prerequisite: null, requires };
  return { id: entry.id, packId, type: 'feat', entry, ...stamps };
}

function spellcastingOf(list: string): Spellcasting {
  return {
    ability: 'int',
    factor: 'full',
    startsAt: 1,
    list,
    cantripsKnown: null,
    spellsKnown: null,
    prepares: 'abilityPlusLevel',
    ritual: false,
    focus: null,
  };
}

function refTo(entry: HomebrewEntry) {
  return { packId: entry.packId, entryId: entry.id };
}

function idsOf(entries: readonly HomebrewEntry[]): string[] {
  return entries.map((entry) => entry.id).sort();
}

const tide = { type: 'subclass', slug: 'tide' } as const;
const homebrew = {
  early: row(EMBER, featureEntry(EMBER, 'ember-trick', tide, 1)),
  later: row(
    EMBER,
    featureEntry(EMBER, 'ember-veil', tide, 6, [{ kind: 'spells', ability: 'spellcasting', spells: [{ spell: 'ember-ward', prepared: 'always' }] }]),
  ),
  granted: row(EMBER, spellEntry(EMBER, 'ember-ward')),
  wizard: row(EMBER, featureEntry(EMBER, 'ember-school', { type: 'class', slug: 'wizard' }, 2)),
  unused: row(EMBER, spellEntry(EMBER, 'ember-unused')),
  lantern: homebrewItem('lantern', 2, {}, EMBER),
  elsewhere: row(OTHER_BREW, spellEntry(OTHER_BREW, 'other-spell')),
};

const sacredReserve: LibraryEntry = {
  id: `${VARIANTS}:feature:sacred-reserve`,
  packId: VARIANTS,
  type: 'feature',
  entry: {
    ...featureEntry(VARIANTS, 'sacred-reserve', { type: 'class', slug: 'cleric' }, 2),
    id: `${VARIANTS}:feature:sacred-reserve`,
    source: { book: 'Variants Test', page: 1 },
    rule: OPTIONAL_FEATURES,
  },
};
const variants: PackHeader = {
  ...packHeaderOf(testRulesPack()),
  id: VARIANTS,
  name: 'Variants Test',
  version: 2,
  optionalRules: [{ id: OPTIONAL_FEATURES, name: 'Optional class features', text: [] }],
};

const BOOK = 'book-test';
const BOOK_RULE = `${entryIdPrefix(BOOK, 'rule')}book-options`;
const bookIdOf = (type: EntryType, slug: string) => `${entryIdPrefix(BOOK, type)}${slug}`;
const bookEntries: LibraryEntry[] = [
  {
    id: bookIdOf('feature', 'book-gift'),
    packId: BOOK,
    type: 'feature',
    entry: { ...featureEntry(BOOK, 'book-gift', { type: 'feat', slug: 'book-feat' }, 1), id: bookIdOf('feature', 'book-gift'), rule: BOOK_RULE },
  },
  {
    id: bookIdOf('feature', 'book-pact'),
    packId: BOOK,
    type: 'feature',
    entry: { ...featureEntry(BOOK, 'book-pact', { type: 'feat', slug: 'book-feat' }, 1), id: bookIdOf('feature', 'book-pact') },
  },
  { id: bookIdOf('class', 'book-sage'), packId: BOOK, type: 'class', entry: { ...classEntry(BOOK, 'book-sage'), id: bookIdOf('class', 'book-sage') } },
  { id: bookIdOf('item', 'book-lamp'), packId: BOOK, type: 'item', entry: { ...itemEntry(BOOK, 'book-lamp'), id: bookIdOf('item', 'book-lamp') } },
];
const book: PackHeader = {
  ...packHeaderOf(testRulesPack()),
  id: BOOK,
  name: 'Book Test',
  version: 3,
  optionalRules: [{ id: BOOK_RULE, name: 'Book options', text: [] }],
};

const campaign: Pick<Campaign, 'packIds' | 'optionalRules'> = {
  packIds: [TEST_PACK_ID, VARIANTS, EMBER, OTHER_BREW],
  optionalRules: [FEATS_RULE_ID, TEST_FEATS_RULE_ID, OPTIONAL_FEATURES],
};

const { character, items } = veylanInput;
const lanternItem = newItem({
  id: 'item-lantern',
  campaignId: 'k1',
  holder: { kind: 'character', id: 'veylan' },
  fields: {
    name: testName('Lantern'),
    quantity: 1,
    weightHundredths: 200,
    value: { amount: 5, coin: 'gp' },
    notes: '',
    needsAttunement: true,
    isContainer: false,
    contentsWeightless: false,
  },
  libraryRef: { packId: EMBER, entryId: homebrew.lantern.id },
  now: 6,
});
function heldItem(entry: HomebrewEntry): Item {
  return newItem({
    id: `item-${entry.id}`,
    campaignId: 'k1',
    holder: { kind: 'character', id: 'brom' },
    fields: {
      name: testName(entry.entry.name),
      quantity: 1,
      weightHundredths: 100,
      value: { amount: 1, coin: 'gp' },
      notes: '',
      needsAttunement: false,
      isContainer: false,
      contentsWeightless: false,
    },
    libraryRef: { packId: entry.packId, entryId: entry.id },
    now: 6,
  });
}
const aboutVeylan = newNote({ id: 'n1', campaignId: 'k1', about: { kind: 'character', id: 'veylan' }, title: '', text: 'Owes Bren a favour.', now: 5 });

function source(patch: Partial<ShareSource> = {}): ShareSource {
  return {
    character: { ...character, lastLevelUp: { before: { ...character }, level: 4, at: 3 } },
    items: [...items, lanternItem],
    notes: [aboutVeylan],
    companions: [],
    campaign,
    entries: [...coreRules().entries, sacredReserve],
    homebrew: Object.values(homebrew),
    packs: [header(SRD_PACK_ID), packHeaderOf(testExtrasPack()), packHeaderOf(testRulesPack()), variants],
    homebrewPacks: [testHomebrewPack(EMBER, 'Ember Brew'), testHomebrewPack(OTHER_BREW, 'Other Brew')],
    ...patch,
  };
}

describe('characterShareData', () => {
  const shared = characterShareData(source(), true);

  it('takes the character without its level-up snapshot, and its items as they are', () => {
    expect(shared.character).toEqual({ ...character, lastLevelUp: null });
    expect(shared.items).toEqual([...items, lanternItem]);
  });

  it('takes the notes only when asked', () => {
    expect(shared.notes).toEqual([aboutVeylan]);
    expect(characterShareData(source(), false).notes).toEqual([]);
  });

  it('names every book pack it uses with its version, and the optional rules its entries need', () => {
    expect(shared.packs).toEqual([
      { id: SRD_PACK_ID, name: 'SRD 5.1', version: header(SRD_PACK_ID).version },
      { id: TEST_EXTRAS_PACK_ID, name: 'Test extras', version: 1 },
      { id: VARIANTS, name: 'Variants Test', version: 2 },
    ]);
    expect(shared.rules).toEqual([
      { id: FEATS_RULE_ID, name: 'Feats' },
      { id: OPTIONAL_FEATURES, name: 'Optional class features' },
    ]);
  });

  it('takes the homebrew it uses, features of later levels and what they grant included', () => {
    expect(shared.homebrew.map((entry) => entry.id).sort()).toEqual(
      [homebrew.early.id, homebrew.later.id, homebrew.granted.id, homebrew.lantern.id].sort(),
    );
    expect(shared.homebrewPacks).toEqual([testHomebrewPack(EMBER, 'Ember Brew')]);
  });

  it('takes a used entry of a homebrew pack the campaign has off, with its pack, and leaves the rest of that pack', () => {
    const off = characterShareData(source({ campaign: { ...campaign, packIds: [TEST_PACK_ID, VARIANTS, OTHER_BREW] } }), true);
    expect(off.homebrew).toEqual([homebrew.lantern]);
    expect(off.homebrewPacks).toEqual([testHomebrewPack(EMBER, 'Ember Brew')]);
  });

  it('takes the homebrew tools, languages and weapons that homebrew grants or offers by slug', () => {
    const one = { kind: 'fixed', value: 1 } as const;
    const gear = {
      tools: toolRow(EMBER, 'ember-tools'),
      language: languageRow(EMBER, 'emberspeech'),
      weapon: weaponRow(EMBER, 'ember-blade'),
      pipes: toolRow(EMBER, 'ember-pipes'),
      tongue: languageRow(EMBER, 'ashtongue'),
      whip: weaponRow(EMBER, 'ember-whip'),
      lens: toolRow(EMBER, 'ember-lens'),
    };
    const kit = homebrewItem(
      'ember-kit',
      1,
      {
        effects: [
          { kind: 'proficiency', type: 'tool', tool: 'ember-tools' },
          { kind: 'proficiency', type: 'language', language: 'emberspeech' },
          { kind: 'proficiency', type: 'weapon', weapon: 'ember-blade' },
          { kind: 'choose', id: 'tool', count: one, of: { type: 'tool', from: ['ember-pipes'] } },
          { kind: 'choose', id: 'language', count: one, of: { type: 'language', from: ['ashtongue'] } },
          { kind: 'choose', id: 'weapon', count: one, of: { type: 'weapon', from: ['ember-whip'] } },
          { kind: 'choose', id: 'expertise', count: one, of: { type: 'expertise', from: ['arcana', { tool: 'ember-lens' }] } },
        ],
      },
      EMBER,
    );
    const shared = characterShareData(
      source({
        character: newCharacter({ id: 'brom', campaignId: 'k1', name: testName('Brom'), now: 1 }),
        items: [heldItem(kit)],
        notes: [],
        homebrew: [...Object.values(homebrew), kit, ...Object.values(gear), toolRow(EMBER, 'ember-unused-tools')],
      }),
      false,
    );
    expect(shared.homebrew.map((entry) => entry.id).sort()).toEqual([kit.id, ...Object.values(gear).map((entry) => entry.id)].sort());
  });

  it('takes the homebrew creatures a homebrew companion, form or rule names, as rows the file stores', () => {
    const creatureRow = (slug: string): HomebrewEntry => {
      const entry = testCreature(EMBER, slug);
      return { id: entry.id, packId: EMBER, type: 'creature', entry, ...stamps };
    };
    const creatures = { shadow: creatureRow('shadow'), raven: creatureRow('ember-raven'), hound: creatureRow('ember-hound') };
    const cloak = homebrewItem(
      'shadow-cloak',
      1,
      {
        effects: [
          { kind: 'state', id: 'twin-image', name: 'Twin Image' },
          { kind: 'companion', id: 'shadow', name: 'Shadow', role: 'summon', creatures: { slugs: ['shadow'] }, state: '#twin-image' },
          { kind: 'state', id: 'form', name: 'Form', pick: { id: 'form', of: { type: 'creature', creatures: { slugs: ['ember-raven'] } } } },
          { kind: 'creatureRule', on: '#shadow', rule: 'widen', creatures: { slugs: ['ember-hound'] } },
        ],
      },
      EMBER,
    );
    const shared = characterShareData(
      source({
        character: newCharacter({ id: 'brom', campaignId: 'k1', name: testName('Brom'), now: 1 }),
        items: [heldItem(cloak)],
        notes: [],
        homebrew: [...Object.values(homebrew), cloak, ...Object.values(creatures), creatureRow('ember-unused')],
      }),
      false,
    );
    expect(shared.homebrew.map((entry) => entry.id).sort()).toEqual([cloak.id, ...Object.values(creatures).map((entry) => entry.id)].sort());
    expect(shared.homebrew.every(isStorableHomebrewEntry)).toBe(true);
  });

  it("follows a homebrew spell's summons and its rules to the homebrew creatures they name", () => {
    const creatureRow = (slug: string): HomebrewEntry => {
      const entry = testCreature(EMBER, slug);
      return { id: entry.id, packId: EMBER, type: 'creature', entry, ...stamps };
    };
    const wisp = creatureRow('ember-wisp');
    const moth = creatureRow('ember-moth');
    const summons = {
      id: 'familiar',
      role: 'familiar' as const,
      creatures: { slugs: ['ember-wisp'] },
      rules: [{ rule: 'widen' as const, creatures: { slugs: ['ember-moth'] } }],
    };
    const ward: HomebrewEntry = { ...homebrew.granted, type: 'spell', entry: { ...spellEntry(EMBER, 'ember-ward'), summons } };
    const shared = characterShareData(
      source({ homebrew: [...Object.values({ ...homebrew, granted: ward }), wisp, moth, creatureRow('ember-unused')] }),
      false,
    );
    expect(shared.homebrew.map((entry) => entry.id)).toEqual(expect.arrayContaining([ward.id, wisp.id, moth.id]));
    expect(shared.homebrew.some((entry) => entry.id === 'homebrew-ember:creature:ember-unused')).toBe(false);
  });

  it('takes the features homebrew grants, lists as options or offers as the children of another feature', () => {
    const one = { kind: 'fixed', value: 1 } as const;
    const owner = { type: 'feat', slug: 'ember-feat' } as const;
    const features = {
      gift: row(EMBER, featureEntry(EMBER, 'ember-gift', owner, 1)),
      option: row(EMBER, featureEntry(EMBER, 'ember-option', owner, 1)),
      low: row(EMBER, featureEntry(EMBER, 'ember-low-stance', owner, 1, [], 'ember-stances')),
      high: row(EMBER, featureEntry(EMBER, 'ember-high-stance', owner, 1, [], 'ember-stances')),
    };
    const stances = row(EMBER, featureEntry(EMBER, 'ember-stances', owner, 1));
    const kit = homebrewItem(
      'ember-kit',
      1,
      {
        effects: [
          { kind: 'feature', feature: 'ember-gift' },
          { kind: 'choose', id: 'option', count: one, of: { type: 'feature', from: ['ember-option'] } },
          { kind: 'choose', id: 'stance', count: one, of: { type: 'feature', from: { childrenOf: 'ember-stances' } } },
        ],
      },
      EMBER,
    );
    const shared = characterShareData(
      source({
        character: newCharacter({ id: 'brom', campaignId: 'k1', name: testName('Brom'), now: 1 }),
        items: [heldItem(kit)],
        notes: [],
        homebrew: [...Object.values(homebrew), kit, stances, ...Object.values(features)],
      }),
      false,
    );
    expect(shared.homebrew.map((entry) => entry.id).sort()).toEqual([kit.id, ...Object.values(features).map((entry) => entry.id)].sort());
  });

  it('takes the options of a state a homebrew item or feature declares, by slug or as the children of the feature', () => {
    const owner = { type: 'feat', slug: 'ember-feat' } as const;
    const options = {
      fly: row(EMBER, featureEntry(EMBER, 'ember-fly', owner, 1)),
      glide: row(EMBER, featureEntry(EMBER, 'ember-glide', owner, 1)),
      soar: row(EMBER, featureEntry(EMBER, 'ember-soar', owner, 1, [], 'ember-wings')),
      dive: row(EMBER, featureEntry(EMBER, 'ember-dive', owner, 1, [], 'ember-wings')),
    };
    const wings = row(
      EMBER,
      featureEntry(EMBER, 'ember-wings', owner, 1, [{ kind: 'state', id: 'shape', name: 'Shape', pick: { id: 'shape', of: { type: 'feature', from: 'children' } } }]),
    );
    const cloak = homebrewItem(
      'ember-cloak',
      1,
      {
        effects: [
          { kind: 'state', id: 'wings', name: 'Wings', pick: { id: 'wings', of: { type: 'feature', from: ['ember-fly', 'ember-glide'] } } },
          { kind: 'feature', feature: 'ember-wings' },
        ],
      },
      EMBER,
    );
    const shared = characterShareData(
      source({
        character: newCharacter({ id: 'brom', campaignId: 'k1', name: testName('Brom'), now: 1 }),
        items: [heldItem(cloak)],
        notes: [],
        homebrew: [...Object.values(homebrew), cloak, wings, ...Object.values(options)],
      }),
      false,
    );
    expect(shared.homebrew.map((entry) => entry.id).sort()).toEqual([cloak.id, wings.id, ...Object.values(options).map((entry) => entry.id)].sort());
  });

  it('takes the subclasses and spells of a homebrew class', () => {
    const { build } = character;
    if (build === null) {
      throw new Error('Veylan is filled in from the rules.');
    }
    const mage = classRow(EMBER, 'ember-mage');
    const linked = {
      circle: subclassRow(EMBER, 'ember-circle', 'ember-mage'),
      circleGift: row(EMBER, featureEntry(EMBER, 'ember-circle-gift', { type: 'subclass', slug: 'ember-circle' }, 3)),
      bolt: row(EMBER, spellEntry(EMBER, 'ember-bolt', ['ember-mage', 'wizard'])),
    };
    const elsewhere = [subclassRow(EMBER, 'ember-oath', 'paladin'), row(EMBER, spellEntry(EMBER, 'ember-wizard-bolt', ['wizard']))];
    const mageBuild = {
      ...build,
      classes: [
        {
          class: { packId: EMBER, entryId: mage.id },
          subclass: null,
          levels: [{ characterLevel: 1, hitPoints: { kind: 'max' } as const, improvement: null }],
          spellsKnown: [],
        },
      ],
    };
    const shared = characterShareData(
      source({ character: { ...character, build: mageBuild }, items: [], homebrew: [mage, ...Object.values(linked), ...elsewhere] }),
      false,
    );
    expect(shared.homebrew.map((entry) => entry.id).sort()).toEqual([mage.id, ...Object.values(linked).map((entry) => entry.id)].sort());
  });

  describe('follows what homebrew points at by slug', () => {
    const { build } = character;
    if (build === null) {
      throw new Error('Veylan is filled in from the rules.');
    }
    const one = { kind: 'fixed', value: 1 } as const;
    const unused = [weaponRow(EMBER, 'ember-unused-blade'), classRow(EMBER, 'ember-unused-class'), subraceRow(EMBER, 'ember-unused-kin', { type: 'race', slug: 'elf' })];

    const shareOf = (patch: Partial<Build>, rows: HomebrewEntry[]) =>
      characterShareData(source({ character: { ...character, build: { ...build, ...patch } }, items: [], notes: [], homebrew: [...rows, ...unused] }), false);

    function classLevel(mage: HomebrewEntry, improvement: Improvement | null = null): BuildClass {
      return { class: refTo(mage), subclass: null, levels: [{ characterLevel: 1, hitPoints: { kind: 'max' }, improvement }], spellsKnown: [] };
    }

    it("takes a homebrew class's starting gear, the choices in its proficiencies and the classes its spell lists name", () => {
      const base = classRow(EMBER, 'ember-mage');
      if (base.type !== 'class') {
        throw new Error('A class row is a class.');
      }
      const progression = {
        ...minimalProgression(['int', 'wis']),
        proficiencies: [{ kind: 'choose', id: 'tools', count: one, of: { type: 'tool', from: ['ember-dice'] } }],
        multiclass: { prerequisites: [], proficiencies: [{ kind: 'proficiency', type: 'language', language: 'emberspeech' }] },
        spellcasting: spellcastingOf('ember-lore'),
        startingEquipment: {
          fixed: [{ kind: 'item', item: 'ember-staff', quantity: 1 }],
          choices: [
            {
              id: 'pack',
              options: [
                { kind: 'bundle', items: [{ kind: 'item', item: 'ember-lamp', quantity: 1 }, { kind: 'category', category: 'arcane-focus' }] },
                { kind: 'item', item: 'ember-pipes', quantity: 1 },
              ],
            },
          ],
        },
      } satisfies ClassEntry['progression'];
      const mage: HomebrewEntry = { ...base, entry: { ...base.entry, progression } };
      const linked = [
        weaponRow(EMBER, 'ember-staff'),
        weaponRow(EMBER, 'ember-lamp'),
        toolRow(EMBER, 'ember-pipes'),
        toolRow(EMBER, 'ember-dice'),
        languageRow(EMBER, 'emberspeech'),
        classRow(EMBER, 'ember-lore'),
        subclassRow(EMBER, 'ember-circle', 'ember-mage', spellcastingOf('ember-rite')),
        classRow(EMBER, 'ember-rite'),
      ];
      const shared = shareOf({ classes: [classLevel(mage)] }, [mage, ...linked]);
      expect(idsOf(shared.homebrew)).toEqual(idsOf([mage, ...linked]));
    });

    it("takes a homebrew background's starting gear", () => {
      const gear = [weaponRow(EMBER, 'ember-lamp'), toolRow(EMBER, 'ember-dice')];
      const background = backgroundRow(EMBER, 'ember-wanderer', [
        { name: 'Ember lamp', item: 'ember-lamp', quantity: 1 },
        { name: 'Ember dice', item: 'ember-dice', quantity: 1 },
        { name: 'Rope', item: null, quantity: 1 },
      ]);
      const shared = shareOf({ background: refTo(background) }, [background, ...gear]);
      expect(idsOf(shared.homebrew)).toEqual(idsOf([background, ...gear]));
    });

    it('takes the features, spells and races homebrew feats and features require, for their names only', () => {
      const feat = featRow(EMBER, 'ember-feat', { features: ['ember-pact'], spells: ['ember-sign'], origin: { races: ['ember-folk'] } });
      const gift = featureEntry(EMBER, 'ember-gift', { type: 'feat', slug: 'ember-feat' }, 1);
      const patron = { type: 'class', slug: 'ember-patron' } as const;
      const pactBolt: Effect = { kind: 'spells', ability: 'spellcasting', spells: [{ spell: 'ember-pact-bolt', prepared: 'always' }] };
      const required = [
        row(EMBER, featureEntry(EMBER, 'ember-pact', patron, 1, [pactBolt])),
        row(EMBER, spellEntry(EMBER, 'ember-sign', ['wizard'])),
        raceRow(EMBER, 'ember-folk'),
        row(EMBER, { ...gift, requires: { spells: ['ember-hex'] } }),
        row(EMBER, spellEntry(EMBER, 'ember-hex', ['wizard'])),
      ];
      const left = [row(EMBER, spellEntry(EMBER, 'ember-pact-bolt')), row(EMBER, featureEntry(EMBER, 'ember-pact-boon', patron, 1, [], 'ember-pact'))];
      const mage = classRow(EMBER, 'ember-mage');
      const shared = shareOf({ classes: [classLevel(mage, { kind: 'feat', feat: refTo(feat) })] }, [mage, feat, ...required, ...left]);
      expect(idsOf(shared.homebrew)).toEqual(idsOf([mage, feat, ...required]));
    });

    it('takes every homebrew race and subrace up the chain of a subrace under a subrace', () => {
      const chain = [
        raceRow(EMBER, 'ember-folk'),
        subraceRow(EMBER, 'ember-kin', { type: 'race', slug: 'ember-folk' }),
        subraceRow(EMBER, 'ember-deep-kin', { type: 'subrace', slug: 'ember-kin' }),
        subraceRow(EMBER, 'ember-deepest-kin', { type: 'subrace', slug: 'ember-deep-kin' }),
      ];
      const [folk, , , deepest] = chain;
      if (folk === undefined || deepest === undefined) {
        throw new Error('The chain has a race and three subraces.');
      }
      const sibling = subraceRow(EMBER, 'ember-ash-kin', { type: 'race', slug: 'ember-folk' });
      const shared = shareOf({ race: { race: refTo(folk), subrace: refTo(deepest), label: null } }, [...chain, sibling]);
      expect(idsOf(shared.homebrew)).toEqual(idsOf(chain));
    });

    it('takes the homebrew parent of a subrace the character names without its race', () => {
      const kin = subraceRow(EMBER, 'ember-kin', { type: 'race', slug: 'ember-folk' });
      const folk = raceRow(EMBER, 'ember-folk');
      if (build.race === null) {
        throw new Error('Veylan has a race.');
      }
      const shared = shareOf({ race: { ...build.race, subrace: refTo(kin) } }, [kin, folk]);
      expect(idsOf(shared.homebrew)).toEqual(idsOf([kin, folk]));
    });

    it('takes a homebrew class a spell list effect adds and the homebrew spells on it, not its features, subclasses or gear', () => {
      const mage = classRow(EMBER, 'ember-mage', {}, [{ kind: 'spellList', lists: ['ember-lore'] }]);
      const lore = classRow(EMBER, 'ember-lore', {
        spellcasting: spellcastingOf('ember-rite'),
        startingEquipment: { fixed: [{ kind: 'item', item: 'ember-lore-staff', quantity: 1 }], choices: [] },
      });
      const loreOwner = { type: 'class', slug: 'ember-lore' } as const;
      const taken = [
        lore,
        row(EMBER, spellEntry(EMBER, 'ember-spark', ['ember-lore'])),
        row(EMBER, featureEntry(EMBER, 'ember-lore-widening', loreOwner, 2, [{ kind: 'spellList', lists: ['ember-glyph'], spells: ['ember-listed'] }])),
        row(EMBER, spellEntry(EMBER, 'ember-glyph-spark', ['ember-glyph'])),
        row(EMBER, spellEntry(EMBER, 'ember-listed', [])),
      ];
      const left = [
        row(EMBER, featureEntry(EMBER, 'ember-lore-deep', loreOwner, 3, [{ kind: 'spellList', lists: ['ember-deep'] }], 'ember-lore-widening')),
        row(EMBER, spellEntry(EMBER, 'ember-deep-spark', ['ember-deep'])),
        row(EMBER, featureEntry(EMBER, 'ember-lore-insight', loreOwner, 1)),
        subclassRow(EMBER, 'ember-lore-path', 'ember-lore'),
        row(EMBER, featureEntry(EMBER, 'ember-lore-path-gift', { type: 'subclass', slug: 'ember-lore-path' }, 3)),
        weaponRow(EMBER, 'ember-lore-staff'),
        classRow(EMBER, 'ember-rite'),
      ];
      const shared = shareOf({ classes: [classLevel(mage)] }, [mage, ...taken, ...left]);
      expect(idsOf(shared.homebrew)).toEqual(idsOf([mage, ...taken]));
    });

    it('follows an entry in full when a requirement names it first and an option grants it later', () => {
      const one = { kind: 'fixed', value: 1 } as const;
      const owner = { type: 'feat', slug: 'ember-unheld-feat' } as const;
      const offer = (feature: string): Effect => ({ kind: 'choose', id: feature, count: one, of: { type: 'feature', from: [feature] } });
      const mage = classRow(EMBER, 'ember-mage', {}, [offer('ember-step')]);
      const feat = featRow(EMBER, 'ember-feat', { features: ['ember-pact'] });
      const pactBolt: Effect = { kind: 'spells', ability: 'spellcasting', spells: [{ spell: 'ember-pact-bolt', prepared: 'always' }] };
      const rows = [
        row(EMBER, featureEntry(EMBER, 'ember-step', owner, 1, [offer('ember-pact')])),
        row(EMBER, featureEntry(EMBER, 'ember-pact', owner, 1, [pactBolt])),
        row(EMBER, spellEntry(EMBER, 'ember-pact-bolt')),
      ];
      const shared = shareOf({ classes: [classLevel(mage, { kind: 'feat', feat: refTo(feat) })] }, [mage, feat, ...rows]);
      expect(idsOf(shared.homebrew)).toEqual(idsOf([mage, feat, ...rows]));
    });

    it('ends on homebrew classes that list each other, features that grant each other and subraces that are each other’s parent', () => {
      if (build.race === null) {
        throw new Error('Veylan has a race.');
      }
      const mage = classRow(EMBER, 'ember-mage', { spellcasting: spellcastingOf('ember-lore') }, [{ kind: 'feature', feature: 'ember-ping' }]);
      const lore = classRow(EMBER, 'ember-lore', { spellcasting: spellcastingOf('ember-mage') });
      const owner = { type: 'feat', slug: 'ember-feat' } as const;
      const ping = row(EMBER, featureEntry(EMBER, 'ember-ping', owner, 1, [{ kind: 'feature', feature: 'ember-pong' }]));
      const pong = row(EMBER, featureEntry(EMBER, 'ember-pong', owner, 1, [{ kind: 'feature', feature: 'ember-ping' }]));
      const kin = subraceRow(EMBER, 'ember-kin', { type: 'subrace', slug: 'ember-ash-kin' });
      const ash = subraceRow(EMBER, 'ember-ash-kin', { type: 'subrace', slug: 'ember-kin' });
      const second: BuildClass = { ...classLevel(lore), levels: [{ characterLevel: 2, hitPoints: { kind: 'max' }, improvement: null }] };
      const shared = shareOf({ classes: [classLevel(mage), second], race: { ...build.race, subrace: refTo(kin) } }, [mage, lore, ping, pong, kin, ash]);
      expect(idsOf(shared.homebrew)).toEqual(idsOf([mage, lore, ping, pong, kin, ash]));
    });

    it('looks a slug up as derive does: an item before a tool, a race else a subrace, the core rules before homebrew', () => {
      const mage = classRow(
        EMBER,
        'ember-mage',
        { startingEquipment: { fixed: [{ kind: 'item', item: 'ember-lamp', quantity: 1 }], choices: [] } },
        [{ kind: 'proficiency', type: 'language', language: 'common' }],
      );
      const lamp = weaponRow(EMBER, 'ember-lamp');
      const feat = featRow(EMBER, 'ember-feat', { origin: { races: ['ember-kin'] } });
      const kin = subraceRow(EMBER, 'ember-kin', { type: 'race', slug: 'ember-folk' });
      const hidden = [toolRow(EMBER, 'ember-lamp'), languageRow(EMBER, 'common')];
      const shared = shareOf({ classes: [classLevel(mage, { kind: 'feat', feat: refTo(feat) })] }, [mage, lamp, feat, kin, raceRow(EMBER, 'ember-folk'), ...hidden]);
      expect(idsOf(shared.homebrew)).toEqual(idsOf([mage, lamp, feat, kin]));
    });

    it('takes the spell a homebrew bonus names, and the contents of a pack item in starting gear but not what those hold', () => {
      const mage = classRow(
        EMBER,
        'ember-mage',
        { startingEquipment: { fixed: [{ kind: 'item', item: 'ember-pack', quantity: 1 }], choices: [] } },
        [{ kind: 'bonus', to: 'spellDamage', value: one, spell: 'ember-flare' }],
      );
      const background = backgroundRow(EMBER, 'ember-wanderer', [{ name: 'Ember sack', item: 'ember-sack', quantity: 1 }]);
      const taken = [
        row(EMBER, spellEntry(EMBER, 'ember-flare')),
        weaponRow(EMBER, 'ember-pack', [
          { item: 'ember-box', quantity: 1 },
          { item: 'ember-dice', quantity: 2 },
        ]),
        weaponRow(EMBER, 'ember-box', [{ item: 'ember-wick', quantity: 1 }]),
        toolRow(EMBER, 'ember-dice'),
        weaponRow(EMBER, 'ember-sack', [{ item: 'ember-rope', quantity: 1 }]),
        weaponRow(EMBER, 'ember-rope'),
      ];
      const shared = shareOf({ classes: [classLevel(mage)], background: refTo(background) }, [mage, background, ...taken, weaponRow(EMBER, 'ember-wick')]);
      expect(idsOf(shared.homebrew)).toEqual(idsOf([mage, background, ...taken]));
    });

    it('names the book packs and rules homebrew effects and spell lists point into, not those of its gear or requirements', () => {
      const bookShareOf = (mage: HomebrewEntry, rows: HomebrewEntry[] = []) =>
        characterShareData(
          source({
            character: { ...character, build: { ...build, classes: [classLevel(mage, rows[0] === undefined ? null : { kind: 'feat', feat: refTo(rows[0]) })] } },
            items: [],
            notes: [],
            campaign: { packIds: [...campaign.packIds, BOOK], optionalRules: [...campaign.optionalRules, BOOK_RULE] },
            entries: [...coreRules().entries, sacredReserve, ...bookEntries],
            homebrew: [mage, ...rows],
            packs: [...source().packs, book],
          }),
          false,
        );
      const granted = bookShareOf(classRow(EMBER, 'ember-mage', {}, [{ kind: 'feature', feature: 'book-gift' }]));
      expect(granted.packs).toContainEqual({ id: BOOK, name: 'Book Test', version: 3 });
      expect(granted.rules).toContainEqual({ id: BOOK_RULE, name: 'Book options' });
      const listed = bookShareOf(classRow(EMBER, 'ember-mage', { spellcasting: spellcastingOf('book-sage') }));
      expect(listed.packs.map(({ id }) => id)).toContain(BOOK);
      expect(listed.rules.map(({ id }) => id)).not.toContain(BOOK_RULE);
      const geared = bookShareOf(classRow(EMBER, 'ember-mage', { startingEquipment: { fixed: [{ kind: 'item', item: 'book-lamp', quantity: 1 }], choices: [] } }), [
        featRow(EMBER, 'ember-feat', { features: ['book-pact'] }),
      ]);
      expect(geared.packs.map(({ id }) => id)).not.toContain(BOOK);
    });

    it('looks up the links of an entry of an off homebrew pack with that pack, and those of an on one without it', () => {
      const offKit = homebrewItem('other-kit', 1, { effects: [{ kind: 'proficiency', type: 'tool', tool: 'other-dice' }] }, OTHER_BREW);
      const onKit = homebrewItem('ember-kit', 1, { effects: [{ kind: 'proficiency', type: 'tool', tool: 'other-pipes' }] }, EMBER);
      const dice = toolRow(OTHER_BREW, 'other-dice');
      const shared = characterShareData(
        source({
          character: newCharacter({ id: 'brom', campaignId: 'k1', name: testName('Brom'), now: 1 }),
          items: [heldItem(offKit), heldItem(onKit)],
          notes: [],
          campaign: { ...campaign, packIds: [TEST_PACK_ID, VARIANTS, EMBER] },
          homebrew: [offKit, onKit, dice, toolRow(OTHER_BREW, 'other-pipes')],
        }),
        false,
      );
      expect(idsOf(shared.homebrew)).toEqual(idsOf([offKit, dice, onKit]));
    });

    it('takes the homebrew class a spell choice offers the list of', () => {
      const charm = homebrewItem(
        'ember-charm',
        1,
        {
          effects: [
            { kind: 'choose', id: 'spell', count: one, of: { type: 'spell', from: { list: 'ember-lore', maxLevel: 1 }, prepared: 'known', ability: 'int' } },
          ],
        },
        EMBER,
      );
      const lore = classRow(EMBER, 'ember-lore');
      const shared = characterShareData(
        source({
          character: newCharacter({ id: 'brom', campaignId: 'k1', name: testName('Brom'), now: 1 }),
          items: [heldItem(charm)],
          notes: [],
          homebrew: [charm, lore, ...unused],
        }),
        false,
      );
      expect(idsOf(shared.homebrew)).toEqual(idsOf([charm, lore]));
    });
  });

  it('takes the homebrew subraces above the stored one, with their traits, whether the campaign has their pack on or off', () => {
    const { build } = character;
    if (build === null || build.race === null) {
      throw new Error('Veylan is filled in from the rules, with a race.');
    }
    const chain = {
      ember: subraceRow(EMBER, 'ember-elf', { type: 'subrace', slug: 'high-elf' }),
      emberGift: row(EMBER, featureEntry(EMBER, 'ember-elf-gift', { type: 'subrace', slug: 'ember-elf' }, 1)),
      moon: subraceRow(EMBER, 'ember-moon', { type: 'subrace', slug: 'ember-elf' }),
    };
    const moonBuild = { ...build, race: { race: build.race.race, subrace: { packId: EMBER, entryId: chain.moon.id }, label: null } };
    const shareOf = (packIds: readonly string[]) =>
      characterShareData(source({ character: { ...character, build: moonBuild }, items: [], homebrew: Object.values(chain), campaign: { ...campaign, packIds: [...packIds] } }), false);
    const ids = Object.values(chain).map((entry) => entry.id).sort();
    expect(shareOf(campaign.packIds).homebrew.map((entry) => entry.id).sort()).toEqual(ids);
    expect(shareOf([TEST_PACK_ID, VARIANTS, OTHER_BREW]).homebrew.map((entry) => entry.id).sort()).toEqual(ids);
  });

  it('names the book pack of a subrace above a homebrew stored subrace', () => {
    const { build } = character;
    if (build === null || build.race === null) {
      throw new Error('Veylan is filled in from the rules, with a race.');
    }
    const ELVES = 'elves-test';
    const starId = homebrewEntryId(ELVES, 'subrace', 'star-elf');
    const star: LibraryEntry = {
      id: starId,
      packId: ELVES,
      type: 'subrace',
      entry: { ...baseOf(ELVES, 'subrace', 'star-elf'), parent: { type: 'race', slug: slugOfId(build.race.race.entryId) }, size: null },
    };
    const elves: PackHeader = { ...packHeaderOf(testRulesPack()), id: ELVES, name: 'Elves Test', version: 3, optionalRules: [] };
    const moon = subraceRow(EMBER, 'ember-moon', { type: 'subrace', slug: 'star-elf' });
    const moonBuild = { ...build, race: { race: build.race.race, subrace: { packId: EMBER, entryId: moon.id }, label: null } };
    const shared = characterShareData(
      source({
        character: { ...character, build: moonBuild },
        campaign: { ...campaign, packIds: [...campaign.packIds, ELVES] },
        entries: [...coreRules().entries, sacredReserve, star],
        homebrew: [moon],
        packs: [...source().packs, elves],
      }),
      false,
    );
    expect(shared.packs).toContainEqual({ id: ELVES, name: 'Elves Test', version: 3 });
    expect(shared.homebrew).toEqual([moon]);
  });

  it('leaves the unused homebrew spells of a book class behind', () => {
    expect(shared.homebrew.some((entry) => entry.id === homebrew.unused.id)).toBe(false);
  });

  it('writes a file that reads back', () => {
    const id = (n: number) => `c0a80000-0000-4000-8000-00000000000${String(n)}`;
    const brom = {
      ...newCharacter({ id: id(1), campaignId: id(2), name: testName('Brom'), now: 1 }),
      spells: [
        {
          id: 's1',
          name: 'Ember Ward',
          level: 1,
          prepared: false,
          alwaysPrepared: false,
          concentration: false,
          ritual: false,
          notes: '',
          libraryRef: { packId: EMBER, entryId: homebrew.granted.id },
          source: null,
          countsFor: null,
        },
      ],
    };
    const note = { ...aboutVeylan, id: id(3), campaignId: id(2), about: { kind: 'character', id: id(1) } as const };
    const data = characterShareData(source({ character: brom, items: [], notes: [note] }), true);
    expect(data.homebrew).toEqual([homebrew.granted]);
    expect(parseCharacterFile(serializeCharacterFile(data, 9))).toEqual({
      ok: true,
      file: { format: 'gefera-character', version: 2, exportedAt: 9, ...data },
    });
  });
});

describe('characterShareData with companions', () => {
  const brom = newCharacter({ id: 'brom', campaignId: 'k1', name: testName('Brom'), now: 1 });
  const creatureRow = (slug: string): HomebrewEntry & { type: 'creature' } => {
    const entry = testCreature(EMBER, slug);
    return { id: entry.id, packId: EMBER, type: 'creature', entry, ...stamps };
  };
  const companionOf = (id: string, creature: CreatureEntry, patch: Partial<Companion> = {}): Companion => ({
    ...newCompanion({
      id,
      owner: brom,
      fields: {
        grant: null,
        role: 'companion',
        state: null,
        nickname: null,
        creature,
        libraryRef: { packId: packIdOf(creature.id), entryId: creature.id },
        castLevel: null,
        creatureType: null,
        maxHitPoints: 11,
      },
      now: 3,
    }),
    ...patch,
  });
  const alone = (patch: Partial<ShareSource>) => source({ character: brom, items: [], notes: [], ...patch });

  it('takes every companion, dismissed and state ones included, as they are', () => {
    const wolf = testCreature(SRD_PACK_ID, 'wolf');
    const companions = [
      companionOf('c1', wolf),
      companionOf('c2', wolf, { setAside: true }),
      companionOf('c3', wolf, { grant: 'item:cloak#shadow', role: 'summon', state: 'item:cloak#wings' }),
    ];
    expect(characterShareData(alone({ companions }), false).companions).toEqual(companions);
  });

  it("names the pack of a companion's book creature", () => {
    const shared = characterShareData(alone({ companions: [companionOf('c1', testCreature(SRD_PACK_ID, 'wolf'))] }), false);
    expect(shared.packs.map((pack) => pack.id)).toEqual([SRD_PACK_ID]);
    expect(characterShareData(alone({}), false).packs).toEqual([]);
  });

  it("takes a companion's homebrew creature with its pack, from a pack the campaign has off too", () => {
    const shade = creatureRow('ember-shade');
    for (const packIds of [campaign.packIds, [TEST_PACK_ID]]) {
      const shared = characterShareData(
        alone({ companions: [companionOf('c1', shade.entry)], homebrew: [...Object.values(homebrew), shade], campaign: { ...campaign, packIds } }),
        false,
      );
      expect(shared.homebrew).toEqual([shade]);
      expect(shared.homebrewPacks).toEqual([testHomebrewPack(EMBER, 'Ember Brew')]);
    }
  });

  it('takes the homebrew creatures of the form held and of the recent forms', () => {
    const { build } = character;
    if (build === null) {
      throw new Error('Veylan is filled in from the rules.');
    }
    const mantle = homebrewItem(
      'ember-mantle',
      1,
      {
        attunement: { required: false, by: null },
        effects: [{ kind: 'state', id: 'form', name: 'Form', pick: { id: 'form', of: { type: 'creature', creatures: { types: ['beast'] } } } }],
      },
      EMBER,
    );
    const worn = { ...heldItem(mantle), holder: { kind: 'character' as const, id: character.id }, equipped: true };
    const key = `item:${worn.id}#form`;
    const forms = { bear: creatureRow('ember-bear'), hawk: creatureRow('ember-hawk'), unused: creatureRow('ember-unused') };
    const shared = (patch: Partial<typeof character>) =>
      characterShareData(
        source({ character: { ...character, ...patch }, items: [worn], notes: [], homebrew: [...Object.values(homebrew), mantle, ...Object.values(forms)] }),
        false,
      ).homebrew.map((entry) => entry.id);
    expect(shared({})).not.toContain(forms.bear.id);
    expect(shared({ states: [key], statePicks: { [key]: 'ember-bear' } })).toContain(forms.bear.id);
    const recent = shared({ recentForms: ['ember-hawk'] });
    expect(recent).toContain(forms.hawk.id);
    expect(recent).not.toContain(forms.bear.id);
    expect(recent).not.toContain(forms.unused.id);
  });
});

describe('packsUsedBy', () => {
  const { build } = character;
  if (build === null) {
    throw new Error('Veylan is filled in from the rules.');
  }

  it('finds a known spell by its slug', () => {
    const library = libraryOf([...coreRules().entries, ...Object.values(homebrew)], [TEST_FEATS_RULE_ID]);
    const knows = {
      ...character,
      build: { ...build, classes: build.classes.map((buildClass) => ({ ...buildClass, spellsKnown: [...buildClass.spellsKnown, 'ember-ward'] })) },
    };
    expect(packsUsedBy({ character: knows, items: [], companions: [], sheet: null, library }).has(EMBER)).toBe(true);
    expect(packsUsedBy({ character: knows, items: [], companions: [], sheet: null, library: null }).has(EMBER)).toBe(false);
  });

  it('finds a pick by its slug, through the choice and through the proficiency it gives', () => {
    const LORE = 'lore-test';
    const library = libraryOf([...coreRules().entries, languageRow(LORE, 'lore-tongue')], [TEST_FEATS_RULE_ID]);
    const picks = { ...build.picks, [`${idOf('feature', 'high-elf-extra-language')}#languages`]: ['lore-tongue'] };
    const speaks = { ...character, build: { ...build, picks } };
    const sheet = derive(speaks, library, items);
    const noProficiencies = { tools: [], languages: [], armor: [], weapons: [] };
    expect(packsUsedBy({ character, items, companions: [], sheet: derive({ ...character, build }, library, items), library }).has(LORE)).toBe(false);
    expect(packsUsedBy({ character: speaks, items, companions: [], sheet: { ...sheet, proficiencies: noProficiencies }, library }).has(LORE)).toBe(true);
    expect(packsUsedBy({ character: speaks, items, companions: [], sheet: { ...sheet, allChoices: [] }, library }).has(LORE)).toBe(true);
  });

  it('names no pack for the feature an item gives', () => {
    const kit = homebrewItem('ember-kit', 1, { attunement: { required: false, by: null }, effects: [{ kind: 'sense', sense: 'darkvision', range: 60 }] }, EMBER);
    const library = libraryOf([...coreRules().entries, kit], [TEST_FEATS_RULE_ID]);
    const held = [{ ...heldItem(kit), equipped: true }];
    const sheet = derive({ ...character, build }, library, held);
    expect(sheet.features.some((feature) => feature.id === `item:${heldItem(kit).id}`)).toBe(true);
    const packs = packsUsedBy({ character, items: held, companions: [], sheet, library });
    expect(packs.has(EMBER)).toBe(true);
    expect(packs.has('item')).toBe(false);
  });

  it('finds an optional feature the rules add to a core class, and its rule', () => {
    const library = libraryOf([...coreRules().entries, sacredReserve], [TEST_FEATS_RULE_ID, OPTIONAL_FEATURES]);
    const sheet = derive({ ...character, build }, library, items);
    expect(packsUsedBy({ character, items, companions: [], sheet, library }).has(VARIANTS)).toBe(true);
    expect(rulesUsedBy({ character, items, companions: [], sheet, library })).toEqual(new Set([FEATS_RULE_ID, OPTIONAL_FEATURES]));
  });
});
