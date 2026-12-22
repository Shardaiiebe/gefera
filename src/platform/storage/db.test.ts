import { Dexie } from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Campaign, CampaignV1, CampaignV2 } from '@/domain/campaign';
import {
  emptyBuildFields,
  newCharacter,
  upgradeCharacterV5,
  type Character,
  type CharacterV1,
  type CharacterV2,
  type CharacterV3,
  type CharacterV5,
} from '@/domain/character';
import { newCompanion } from '@/domain/companion';
import { emptyDraftBuild, newDraft, type Draft, type DraftV1 } from '@/domain/draft';
import type { Item } from '@/domain/inventory';
import { newNote } from '@/domain/note';
import { newPartyMember, type PartyMemberV1 } from '@/domain/party';
import { HOMEBREW_PACK_ID, libraryEntriesOf, PACK_FORMAT_VERSION } from '@/domain/pack';
import { upgradePackV1, upgradePackV2 } from '@/domain/packUpgrade';
import { newPlace } from '@/domain/place';
import type { Spell } from '@/domain/play';
import { homebrewItem, testHomebrewPack, testPack, testPackV1 } from '@/domain/testPacks';
import { CLASS_DEFAULTS } from '@/rules/classDefaults';
import { GeferaDb } from './db';
import { companionFields, validName } from './testHelpers';

afterEach(async () => {
  vi.useRealTimers();
  await Dexie.delete('gefera');
});

const FEATS = 'srd-5.1:rule:feats';

const PACK_DEFAULTS = { packIds: ['srd-5.1'], optionalRules: [FEATS], levelling: 'milestone' as const, rollEachDart: false };

// Campaigns exactly as versions 1 to 6 stored them, before packs.
const campaigns: CampaignV1[] = [
  { id: 'a', name: 'The Salt Road', createdAt: 1_000, updatedAt: 2_000 },
  { id: 'b', name: 'The Tin Crown', createdAt: 3_000, updatedAt: 3_000 },
];

function v1Character(id: string, campaignId: string, createdAt: number): CharacterV1 {
  const base = newCharacter({ id, campaignId, name: validName(`Hero ${id}`), now: createdAt });
  return {
    id: base.id,
    campaignId: base.campaignId,
    name: base.name,
    race: 'Half-elf',
    classes: [
      { name: 'Cleric', level: 3 },
      { name: 'Rogue', level: 2 },
    ],
    abilityScores: { str: 8, dex: 14, con: 12, int: 10, wis: 18, cha: 13 },
    saveProficiencies: { ...base.saveProficiencies, wis: true },
    skills: { ...base.skills, stealth: 'expertise' },
    hitPoints: { current: 7, max: 31, temporary: 4 },
    armorClass: 16,
    speed: 25,
    createdAt,
    updatedAt: createdAt + 500,
  };
}

const NO_PLAY = {
  spells: [],
  spellSlots: Array.from({ length: 9 }, () => ({ max: 0, used: 0 })),
  pactSlots: { count: 0, level: 1, used: 0 },
  resources: [],
  hitDice: { d6: { max: 0, used: 0 }, d8: { max: 0, used: 0 }, d10: { max: 0, used: 0 }, d12: { max: 0, used: 0 } },
  deathSaves: { successes: 0, failures: 0 },
  conditions: [],
  exhaustion: 0,
  concentration: null,
  states: [],
  statePicks: {},
  extraSlots: [0, 0, 0, 0, 0, 0, 0, 0, 0],
  formHitPoints: null,
  recentForms: [],
};

const NO_BUILD = emptyBuildFields();

const NEW_FIELDS = {
  archived: false,
  proficiencies: { tools: [], languages: [], armor: [], weapons: [] },
  attunementLimit: 3,
  coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
  ...NO_PLAY,
  ...NO_BUILD,
};

function v2Character(id: string, campaignId: string, createdAt: number): CharacterV2 {
  return {
    ...v1Character(id, campaignId, createdAt),
    archived: id === 'h2',
    proficiencies: { tools: [{ name: 'Lute', proficiency: 'proficient' }], languages: ['Common'], armor: [], weapons: [] },
  };
}

// A draft exactly as version 3 stored it, before tool abilities and ability score methods.
function v1Draft(id: string, campaignId: string, createdAt: number): DraftV1 {
  const base = newDraft({ id, campaignId, now: createdAt });
  return {
    id: base.id,
    campaignId: base.campaignId,
    name: 'Veylan',
    race: '',
    classes: [{ name: 'Rogue', level: null }],
    abilityScores: { str: 8, dex: 17, con: null, int: null, wis: 12, cha: null },
    saveProficiencies: { ...base.saveProficiencies, dex: true },
    skills: { ...base.skills, stealth: 'expertise' },
    hitPoints: { max: null },
    armorClass: 14,
    speed: null,
    proficiencies: {
      tools: [{ name: "Thieves' tools", proficiency: 'expertise' }],
      languages: ['Common', "Thieves' cant"],
      armor: ['Light armor'],
      weapons: [],
    },
    createdAt,
    updatedAt: createdAt + 500,
  };
}

// A character as version 4 stored it before tools had an ability.
function v4Character(
  id: string,
  campaignId: string,
  createdAt: number,
): CharacterV2 & Pick<Character, 'attunementLimit' | 'coins'> {
  return {
    ...v2Character(id, campaignId, createdAt),
    attunementLimit: id === 'h2' ? 5 : 3,
    coins: { cp: 1, sp: 0, ep: 0, gp: 12, pp: 0 },
  };
}

const upgradedCampaigns = campaigns.map((campaign) => ({ ...campaign, ...PACK_DEFAULTS }));

// Version 24 switches the PHB on in every campaign, since it was built in before.
function phbOn<T extends { packIds: string[] }>(campaign: T): T {
  return { ...campaign, packIds: [...campaign.packIds, 'phb-2014'] };
}

const currentCampaigns = upgradedCampaigns.map(phbOn);

// Campaigns exactly as versions 7 and 8 stored them, before the Feats rule was on by default.
const v7Campaigns = campaigns.map((campaign) => ({ ...campaign, packIds: ['srd-5.1'], optionalRules: [] }));

// The schema exactly as versions 1 to 23 shipped; versions 5, 9 to 21 and 23 changed no stores.
function shippedDatabase(version: 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23): Dexie {
  const shipped = new Dexie('gefera');
  shipped.version(1).stores({ campaigns: 'id, createdAt' });
  shipped.version(2).stores({ characters: 'id, [campaignId+createdAt]' });
  shipped.version(3).stores({ drafts: 'id, [campaignId+createdAt]' });
  shipped.version(4).stores({
    items: 'id, campaignId, [holder.kind+holder.id]',
    places: 'id, [campaignId+createdAt]',
    partyMembers: 'id, [campaignId+createdAt]',
    notes: 'id, [campaignId+createdAt], [about.kind+about.id]',
  });
  if (version >= 5) {
    shipped.version(5).stores({});
  }
  if (version >= 6) {
    shipped.version(6).stores({ allies: 'id, [campaignId+createdAt]' });
  }
  if (version >= 7) {
    shipped.version(7).stores({ packs: 'id', packEntries: 'id, packId, [packId+type]', homebrewEntries: 'id, type' });
  }
  if (version >= 8) {
    shipped.version(8).stores({ homebrewPacks: 'id', homebrewEntries: 'id, type, packId' });
  }
  if (version >= 9) {
    shipped.version(9).stores({});
  }
  if (version >= 10) {
    shipped.version(10).stores({});
  }
  if (version >= 11) {
    shipped.version(11).stores({});
  }
  if (version >= 12) {
    shipped.version(12).stores({});
  }
  if (version >= 13) {
    shipped.version(13).stores({});
  }
  if (version >= 14) {
    shipped.version(14).stores({});
  }
  if (version >= 15) {
    shipped.version(15).stores({});
  }
  if (version >= 16) {
    shipped.version(16).stores({});
  }
  if (version >= 17) {
    shipped.version(17).stores({});
  }
  if (version >= 18) {
    shipped.version(18).stores({});
  }
  if (version >= 19) {
    shipped.version(19).stores({});
  }
  if (version >= 20) {
    shipped.version(20).stores({});
  }
  if (version >= 21) {
    shipped.version(21).stores({});
  }
  if (version >= 22) {
    shipped.version(22).stores({ companions: 'id, [characterId+createdAt], [campaignId+createdAt]' });
  }
  if (version >= 23) {
    shipped.version(23).stores({});
  }
  return shipped;
}

async function seedVersion7(rows: { campaigns: readonly object[]; homebrew: readonly object[] }): Promise<void> {
  const shipped = shippedDatabase(7);
  await shipped.table('campaigns').bulkAdd(rows.campaigns);
  await shipped.table('homebrewEntries').bulkAdd(rows.homebrew);
  await shipped.table('packs').add({ ...testPack('test-book'), entryCount: 13, importedAt: 1 });
  shipped.close();
}

async function seedLibrary(version: 8 | 9 | 10, rows: {
  campaigns: readonly object[];
  packEntries: readonly object[];
  homebrewPacks: readonly object[];
  homebrew: readonly object[];
}): Promise<void> {
  const shipped = shippedDatabase(version);
  await shipped.table('campaigns').bulkAdd(rows.campaigns);
  await shipped.table('packEntries').bulkAdd(rows.packEntries);
  await shipped.table('homebrewPacks').bulkAdd(rows.homebrewPacks);
  await shipped.table('homebrewEntries').bulkAdd(rows.homebrew);
  shipped.close();
}

// A library row exactly as versions 7 and 8 stored it, before entries could belong to an optional rule.
function withoutRule(row: { entry: object }): object {
  return { ...row, entry: Object.fromEntries(Object.entries(row.entry).filter(([key]) => key !== 'rule')) };
}

const FORMAT_2_FIELDS = ['effects', 'progression', 'spellcasting', 'size', 'requires', 'weapon', 'armor'];

// A library row exactly as versions 7 to 10 stored it, in pack format 1.
function formatV1(row: { entry: object }): object {
  return { ...row, entry: Object.fromEntries(Object.entries(row.entry).filter(([key]) => !FORMAT_2_FIELDS.includes(key))) };
}

async function seedVersion4(characters: readonly object[], drafts: readonly object[]): Promise<void> {
  const shipped = shippedDatabase(4);
  await shipped.table('campaigns').bulkAdd(campaigns);
  await shipped.table('characters').bulkAdd(characters);
  await shipped.table('drafts').bulkAdd(drafts);
  shipped.close();
}

async function seedVersion6(
  rows: { campaigns: readonly object[]; characters: readonly object[]; items: readonly object[] },
): Promise<void> {
  const shipped = shippedDatabase(6);
  await shipped.table('campaigns').bulkAdd(rows.campaigns);
  await shipped.table('characters').bulkAdd(rows.characters);
  await shipped.table('items').bulkAdd(rows.items);
  shipped.close();
}

async function seedVersion5(characters: readonly object[], partyMembers: readonly object[]): Promise<void> {
  const shipped = shippedDatabase(5);
  await shipped.table('campaigns').bulkAdd(campaigns);
  await shipped.table('characters').bulkAdd(characters);
  await shipped.table('partyMembers').bulkAdd(partyMembers);
  shipped.close();
}

// A character exactly as versions 4 and 5 stored it, before spells, resources and conditions.
function v3Character(id: string, campaignId: string, createdAt: number): CharacterV3 {
  return {
    ...v4Character(id, campaignId, createdAt),
    proficiencies: {
      tools: [{ name: "Thieves' tools", proficiency: 'expertise', ability: 'dex' }],
      languages: ['Common'],
      armor: [],
      weapons: [],
    },
  };
}

// A party member exactly as versions 4 and 5 stored it, before conditions.
function v1Member(id: string, campaignId: string, createdAt: number): PartyMemberV1 {
  return {
    id,
    campaignId,
    name: `Member ${id}`,
    className: 'Fighter',
    player: 'Sam',
    hitPoints: { current: null, max: null },
    armorClass: 18,
    createdAt,
    updatedAt: createdAt + 1,
  };
}

function withoutRef<T extends { libraryRef: unknown }>(record: T): Omit<T, 'libraryRef'> {
  return Object.fromEntries(Object.entries(record).filter(([key]) => key !== 'libraryRef')) as Omit<T, 'libraryRef'>;
}

function item(id: string, campaignId: string, holder: Item['holder'], isContainer = false): Item {
  return {
    id,
    campaignId,
    holder,
    name: id,
    quantity: 1,
    weightHundredths: 100,
    value: { amount: 0, coin: 'gp' },
    notes: '',
    needsAttunement: false,
    attuned: false,
    equipped: false,
    gear: null,
    chargesUsed: 0,
    usesKept: {},
    madeFor: [],
    isContainer,
    contentsWeightless: false,
    libraryRef: null,
    createdAt: 1,
    updatedAt: 1,
  };
}

function without(record: object, keys: readonly string[]): object {
  return Object.fromEntries(Object.entries(record).filter(([key]) => !keys.includes(key)));
}

// An item exactly as versions 7 to 11 stored it, before it could be equipped.
function withoutGear(record: object): object {
  return without(record, ['equipped', 'gear', 'chargesUsed', 'usesKept', 'madeFor']);
}

describe('GeferaDb', () => {
  it('upgrades a version 1 database and keeps its campaigns', async () => {
    // The schema exactly as version 1 shipped.
    const shipped = new Dexie('gefera');
    shipped.version(1).stores({ campaigns: 'id, createdAt' });
    await shipped.table('campaigns').bulkAdd(campaigns);
    shipped.close();

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(upgraded.verno).toBe(24);
    expect(await upgraded.campaigns.orderBy('createdAt').toArray()).toEqual(currentCampaigns);
    expect(await upgraded.characters.toArray()).toEqual([]);
    expect(await upgraded.drafts.toArray()).toEqual([]);
    expect(await upgraded.items.count()).toBe(0);
    expect(await upgraded.places.count()).toBe(0);
    expect(await upgraded.partyMembers.count()).toBe(0);
    expect(await upgraded.notes.count()).toBe(0);
    expect(
      await upgraded.characters.where('[campaignId+createdAt]').between(['a', Dexie.minKey], ['a', Dexie.maxKey]).count(),
    ).toBe(0);
    upgraded.close();
  });

  it('upgrades a version 2 database and gives its characters the new fields', async () => {
    const characters = [v1Character('h1', 'a', 1_500), v1Character('h2', 'b', 3_500)];
    // The schema exactly as versions 1 and 2 shipped.
    const shipped = new Dexie('gefera');
    shipped.version(1).stores({ campaigns: 'id, createdAt' });
    shipped.version(2).stores({ characters: 'id, [campaignId+createdAt]' });
    await shipped.table('campaigns').bulkAdd(campaigns);
    await shipped.table('characters').bulkAdd(characters);
    shipped.close();

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(upgraded.verno).toBe(24);
    expect(await upgraded.campaigns.orderBy('createdAt').toArray()).toEqual(currentCampaigns);
    expect(await upgraded.characters.orderBy('id').toArray()).toEqual(
      characters.map((character) => ({ ...character, ...NEW_FIELDS })),
    );
    expect(
      await upgraded.characters.where('[campaignId+createdAt]').between(['a', Dexie.minKey], ['a', Dexie.maxKey]).toArray(),
    ).toMatchObject([{ id: 'h1' }]);
    upgraded.close();
  });

  it('upgrades a version 3 database and gives its characters and drafts the new fields', async () => {
    const characters = [v2Character('h1', 'a', 1_500), v2Character('h2', 'b', 3_500)];
    const drafts = [v1Draft('d1', 'a', 2_000), v1Draft('d2', 'b', 4_000)];
    // The schema exactly as versions 1 to 3 shipped.
    const shipped = new Dexie('gefera');
    shipped.version(1).stores({ campaigns: 'id, createdAt' });
    shipped.version(2).stores({ characters: 'id, [campaignId+createdAt]' });
    shipped.version(3).stores({ drafts: 'id, [campaignId+createdAt]' });
    await shipped.table('campaigns').bulkAdd(campaigns);
    await shipped.table('characters').bulkAdd(characters);
    await shipped.table('drafts').bulkAdd(drafts);
    shipped.close();

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(upgraded.verno).toBe(24);
    expect(await upgraded.campaigns.orderBy('createdAt').toArray()).toEqual(currentCampaigns);
    expect(await upgraded.characters.orderBy('id').toArray()).toEqual(
      characters.map((character) => ({
        ...character,
        proficiencies: { ...character.proficiencies, tools: [{ name: 'Lute', proficiency: 'proficient', ability: null }] },
        attunementLimit: 3,
        coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
        ...NO_PLAY,
        ...NO_BUILD,
      })),
    );
    expect(await upgraded.drafts.orderBy('id').toArray()).toEqual(
      drafts.map((draft) => ({
        ...draft,
        abilityMethod: 'manual',
        pointBuyBudget: 27,
        build: null,
        proficiencies: {
          ...draft.proficiencies,
          tools: [{ name: "Thieves' tools", proficiency: 'expertise', ability: null }],
        },
      })),
    );
    expect(
      await upgraded.drafts.where('[campaignId+createdAt]').between(['b', Dexie.minKey], ['b', Dexie.maxKey]).primaryKeys(),
    ).toEqual(['d2']);
    upgraded.close();
  });

  it('upgrades a version 4 database whose rows lack tool abilities and ability score methods', async () => {
    const characters = [v4Character('h1', 'a', 1_500), v4Character('h2', 'b', 3_500)];
    const drafts = [v1Draft('d1', 'a', 2_000), v1Draft('d2', 'b', 4_000)];
    await seedVersion4(characters, drafts);

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(upgraded.verno).toBe(24);
    expect(await upgraded.campaigns.orderBy('createdAt').toArray()).toEqual(currentCampaigns);
    expect(await upgraded.characters.orderBy('id').toArray()).toEqual(
      characters.map((character) => ({
        ...character,
        proficiencies: { ...character.proficiencies, tools: [{ name: 'Lute', proficiency: 'proficient', ability: null }] },
        ...NO_PLAY,
        ...NO_BUILD,
      })),
    );
    expect(await upgraded.drafts.orderBy('id').toArray()).toEqual(
      drafts.map((draft) => ({
        ...draft,
        abilityMethod: 'manual',
        pointBuyBudget: 27,
        build: null,
        proficiencies: {
          ...draft.proficiencies,
          tools: [{ name: "Thieves' tools", proficiency: 'expertise', ability: null }],
        },
      })),
    );
    expect(
      await upgraded.characters.where('[campaignId+createdAt]').between(['b', Dexie.minKey], ['b', Dexie.maxKey]).primaryKeys(),
    ).toEqual(['h2']);
    upgraded.close();
  });

  it('leaves version 4 rows that already have tool abilities and ability score methods untouched', async () => {
    const character: CharacterV3 = {
      ...v3Character('h1', 'a', 1_500),
      proficiencies: {
        tools: [
          { name: "Thieves' tools", proficiency: 'expertise', ability: 'dex' },
          { name: 'Lute', proficiency: 'proficient', ability: null },
        ],
        languages: ['Common'],
        armor: [],
        weapons: [],
      },
    };
    const draft: Draft = {
      ...newDraft({ id: 'd1', campaignId: 'a', now: 2_000 }),
      abilityMethod: 'pointBuy',
      pointBuyBudget: 30,
      proficiencies: {
        tools: [{ name: 'Lute', proficiency: 'proficient', ability: 'cha' }],
        languages: [],
        armor: [],
        weapons: [],
      },
    };
    await seedVersion4([character], [draft]);

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(upgraded.verno).toBe(24);
    expect(await upgraded.characters.toArray()).toEqual([{ ...character, ...NO_PLAY, ...NO_BUILD }]);
    expect(await upgraded.drafts.toArray()).toEqual([{ ...draft, build: null }]);
    upgraded.close();
  });

  it('upgrades a version 5 database: play fields on characters, conditions on party members, an allies store', async () => {
    const characters = [v3Character('h1', 'a', 1_500), { ...v3Character('h2', 'b', 3_500), archived: true }];
    const members = [v1Member('m1', 'a', 10), { ...v1Member('m2', 'b', 20), hitPoints: { current: 3, max: 9 } }];
    await seedVersion5(characters, members);

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(upgraded.verno).toBe(24);
    expect(await upgraded.campaigns.orderBy('createdAt').toArray()).toEqual(currentCampaigns);
    expect(await upgraded.characters.orderBy('id').toArray()).toEqual(
      characters.map((character) => ({ ...character, ...NO_PLAY, ...NO_BUILD })),
    );
    expect(await upgraded.partyMembers.orderBy('id').toArray()).toEqual(
      members.map((member) => ({ ...member, conditions: [] })),
    );
    expect(await upgraded.allies.count()).toBe(0);
    expect(
      await upgraded.characters.where('[campaignId+createdAt]').between(['b', Dexie.minKey], ['b', Dexie.maxKey]).primaryKeys(),
    ).toEqual(['h2']);
    upgraded.close();
  });

  it('keeps the play fields and conditions version 5 rows already have, so the upgrade can run twice', async () => {
    const played: CharacterV5 = {
      ...v3Character('h1', 'a', 1_500),
      ...NO_PLAY,
      hitPoints: { current: 0, max: 31, temporary: 0 },
      spellSlots: NO_PLAY.spellSlots.map((slot, index) => (index === 0 ? { max: 4, used: 2 } : slot)),
      resources: [
        { id: 'r1', name: 'Ki', max: 4, used: 1, pool: true, recovery: { on: 'shortRest', amount: { kind: 'all' } } },
      ],
      deathSaves: { successes: 1, failures: 1 },
      conditions: ['unconscious'],
      exhaustion: 2,
      concentration: 'Bless',
    };
    const halfway = { ...v3Character('h2', 'a', 1_600), exhaustion: 3 };
    const member = { ...v1Member('m1', 'a', 10), conditions: ['prone'] };
    await seedVersion5([played, halfway], [member]);

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(await upgraded.characters.orderBy('id').toArray()).toEqual([upgradeCharacterV5(played), { ...halfway, ...NO_PLAY, exhaustion: 3, ...NO_BUILD }]);
    expect(await upgraded.partyMembers.toArray()).toEqual([member]);
    upgraded.close();
  });

  it('upgrades a version 6 database: default packs on campaigns, no library link on spells and items', async () => {
    const played: CharacterV5 = {
      ...v3Character('h1', 'a', 1_500),
      ...NO_PLAY,
      spells: [
        { id: 's1', name: 'Bless', level: 1, prepared: true, alwaysPrepared: false, concentration: true, ritual: false, notes: 'Three', libraryRef: null },
        { id: 's2', name: 'Light', level: 0, prepared: false, alwaysPrepared: false, concentration: false, ritual: false, notes: '', libraryRef: null },
      ],
      resources: [{ id: 'r1', name: 'Ki', max: 4, used: 1, pool: true, recovery: { on: 'shortRest', amount: { kind: 'all' } } }],
      conditions: ['prone'],
      concentration: 'Bless',
    };
    const storedSpells = played.spells.map(withoutRef);
    const unplayed = { ...v3Character('h2', 'b', 3_500), ...NO_PLAY };
    const items: Item[] = [
      item('box', 'a', { kind: 'character', id: 'h1' }, true),
      { ...item('rope', 'a', { kind: 'container', id: 'box' }), quantity: 3, notes: '50 feet' },
    ];
    await seedVersion6({
      campaigns,
      characters: [{ ...played, spells: storedSpells }, unplayed],
      items: items.map(withoutRef).map(withoutGear),
    });

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(upgraded.verno).toBe(24);
    expect(await upgraded.campaigns.orderBy('createdAt').toArray()).toEqual(currentCampaigns);
    expect(await upgraded.characters.orderBy('id').toArray()).toEqual([played, unplayed].map(upgradeCharacterV5));
    expect(await upgraded.items.orderBy('id').toArray()).toEqual(items);
    expect(await upgraded.packs.count()).toBe(0);
    expect(await upgraded.packEntries.count()).toBe(0);
    expect(await upgraded.homebrewEntries.count()).toBe(0);
    expect(await upgraded.items.where('[holder.kind+holder.id]').equals(['container', 'box']).primaryKeys()).toEqual([
      'rope',
    ]);
    upgraded.close();
  });

  it('keeps the packs and library links version 6 rows already have, so the upgrade can run twice', async () => {
    const linked = { packId: 'srd-5.1', entryId: 'srd-5.1:spell:bless' };
    const campaign: CampaignV2 = {
      id: 'a',
      name: 'The Salt Road',
      packIds: ['test-pack'],
      optionalRules: ['test-pack:rule:flanking'],
      createdAt: 1_000,
      updatedAt: 2_000,
    };
    const halfway = { id: 'b', name: 'The Tin Crown', packIds: [], createdAt: 3_000, updatedAt: 3_000 };
    const character: CharacterV5 = {
      ...v3Character('h1', 'a', 1_500),
      ...NO_PLAY,
      spells: [
        { id: 's1', name: 'Bless', level: 1, prepared: true, alwaysPrepared: false, concentration: true, ritual: false, notes: '', libraryRef: linked },
      ],
    };
    const mixed = {
      ...v3Character('h2', 'a', 1_600),
      ...NO_PLAY,
      spells: [
        { id: 's2', name: 'Light', level: 0, prepared: false, alwaysPrepared: false, concentration: false, ritual: false, notes: '', libraryRef: linked },
        { id: 's3', name: 'Guidance', level: 0, prepared: false, alwaysPrepared: false, concentration: true, ritual: false, notes: '' },
      ],
    };
    const rope: Item = { ...item('rope', 'a', { kind: 'character', id: 'h1' }), libraryRef: { packId: 'p', entryId: 'p:item:rope' } };
    await seedVersion6({ campaigns: [campaign, halfway], characters: [character, mixed], items: [rope] });

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(await upgraded.campaigns.orderBy('id').toArray()).toEqual([
      { ...campaign, optionalRules: ['test-pack:rule:flanking', FEATS], levelling: 'milestone', rollEachDart: false },
      { ...halfway, optionalRules: [FEATS], levelling: 'milestone', rollEachDart: false },
    ].map(phbOn));
    expect(await upgraded.characters.orderBy('id').toArray()).toEqual([
      upgradeCharacterV5(character),
      upgradeCharacterV5({ ...mixed, spells: mixed.spells.map((spell) => ({ libraryRef: null, ...spell })) }),
    ]);
    expect(await upgraded.items.toArray()).toEqual([rope]);
    upgraded.close();
  });

  it('upgrades a version 7 database with homebrew: a Homebrew pack, on in every campaign', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(9_000);
    const homebrew = [homebrewItem('lantern', 1), homebrewItem('compass', 2)];
    await seedVersion7({ campaigns: v7Campaigns, homebrew: homebrew.map(withoutRule) });

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(upgraded.verno).toBe(24);
    expect(await upgraded.homebrewPacks.toArray()).toEqual([
      { id: 'homebrew', name: 'Homebrew', createdAt: 9_000, updatedAt: 9_000 },
    ]);
    expect(await upgraded.campaigns.orderBy('createdAt').toArray()).toEqual(
      upgradedCampaigns.map((campaign) => ({ ...campaign, packIds: ['srd-5.1', 'homebrew', 'phb-2014'] })),
    );
    expect(await upgraded.homebrewEntries.orderBy('id').toArray()).toEqual([homebrew[1], homebrew[0]]);
    expect(await upgraded.homebrewEntries.where('packId').equals('homebrew').count()).toBe(2);
    expect(await upgraded.packs.count()).toBe(1);
    upgraded.close();
  });

  it('upgrades a version 7 database without homebrew: no homebrew pack, no homebrew switch', async () => {
    await seedVersion7({ campaigns: v7Campaigns, homebrew: [] });

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(upgraded.verno).toBe(24);
    expect(await upgraded.homebrewPacks.count()).toBe(0);
    expect(await upgraded.campaigns.orderBy('createdAt').toArray()).toEqual(currentCampaigns);
    upgraded.close();
  });

  it('switches the Homebrew pack on only where it is off, so the upgrade can run twice', async () => {
    const on: CampaignV2 = {
      id: 'a',
      name: 'A',
      packIds: ['homebrew', 'srd-5.1'],
      optionalRules: [],
      createdAt: 1,
      updatedAt: 2,
    };
    const off: CampaignV2 = { id: 'b', name: 'B', packIds: [], optionalRules: [], createdAt: 3, updatedAt: 4 };
    await seedVersion7({ campaigns: [on, off], homebrew: [homebrewItem('lantern', 1)] });

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(await upgraded.campaigns.orderBy('createdAt').toArray()).toEqual([
      { ...on, optionalRules: [FEATS], levelling: 'milestone', rollEachDart: false },
      { ...off, packIds: ['homebrew'], optionalRules: [FEATS], levelling: 'milestone', rollEachDart: false },
    ].map(phbOn));
    expect(await upgraded.homebrewPacks.count()).toBe(1);
    upgraded.close();
  });

  it('upgrades a version 8 database: no optional rule on library entries, the Feats rule on in every campaign', async () => {
    const packRows = libraryEntriesOf(testPack('test-book'));
    const homebrew = [homebrewItem('lantern', 1), homebrewItem('rope', 2, {}, 'homebrew-ours')];
    await seedLibrary(8, {
      campaigns: v7Campaigns,
      packEntries: packRows.map(withoutRule),
      homebrewPacks: [testHomebrewPack(), testHomebrewPack('homebrew-ours', 'Our Brew')],
      homebrew: homebrew.map(withoutRule),
    });

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(upgraded.verno).toBe(24);
    expect(await upgraded.campaigns.orderBy('createdAt').toArray()).toEqual(currentCampaigns);
    const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1);
    expect((await upgraded.packEntries.toArray()).sort(byId)).toEqual([...packRows].sort(byId));
    expect((await upgraded.homebrewEntries.toArray()).sort(byId)).toEqual([...homebrew].sort(byId));
    expect(await upgraded.packEntries.where('[packId+type]').equals(['test-book', 'feat']).count()).toBe(1);
    upgraded.close();
  });

  it('keeps the rules version 8 rows already have, so the upgrade can run twice', async () => {
    const [fireball, ...rest] = libraryEntriesOf(testPack('test-book'));
    if (fireball === undefined) {
      throw new Error('The test pack has entries.');
    }
    const tied = { ...fireball, entry: { ...fireball.entry, rule: 'test-book:rule:flanking' } };
    const feats: CampaignV2 = {
      id: 'a',
      name: 'A',
      packIds: ['test-book'],
      optionalRules: ['test-book:rule:flanking', FEATS],
      createdAt: 1,
      updatedAt: 2,
    };
    const off: CampaignV2 = { id: 'b', name: 'B', packIds: [], optionalRules: [], createdAt: 3, updatedAt: 4 };
    await seedLibrary(8, {
      campaigns: [feats, off],
      packEntries: [tied, ...rest.map(withoutRule)],
      homebrewPacks: [testHomebrewPack()],
      homebrew: [homebrewItem('lantern', 1)],
    });

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(await upgraded.campaigns.orderBy('id').toArray()).toEqual([
      { ...feats, levelling: 'milestone', rollEachDart: false },
      { ...off, optionalRules: [FEATS], levelling: 'milestone', rollEachDart: false },
    ].map(phbOn));
    expect(await upgraded.packEntries.get(tied.id)).toEqual(tied);
    expect((await upgraded.packEntries.toArray()).filter((row) => !('rule' in row.entry))).toEqual([]);
    expect(await upgraded.homebrewEntries.toArray()).toEqual([homebrewItem('lantern', 1)]);
    upgraded.close();
  });

  it('upgrades a version 9 database: a subclass without a title gets its name, other rows stay', async () => {
    const packRows = libraryEntriesOf(testPack('test-book'));
    const titled = libraryEntriesOf(testPack('other'));
    const subclass = packRows.find((row) => row.type === 'subclass');
    if (subclass === undefined) {
      throw new Error('The test pack has a subclass.');
    }
    const { title, ...untitled } = subclass.entry;
    const withSubclass = (entry: object) => packRows.map((row) => (row === subclass ? { ...row, entry } : row));
    await seedLibrary(9, {
      campaigns: [],
      packEntries: [...withSubclass(untitled), ...titled],
      homebrewPacks: [testHomebrewPack()],
      homebrew: [homebrewItem('lantern', 1)],
    });

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(title).toBe('The Champion');
    expect(upgraded.verno).toBe(24);
    const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1);
    expect((await upgraded.packEntries.toArray()).sort(byId)).toEqual(
      [...withSubclass({ ...untitled, title: 'Champion' }), ...titled].sort(byId),
    );
    expect(await upgraded.homebrewEntries.toArray()).toEqual([homebrewItem('lantern', 1)]);
    upgraded.close();
  });

  it('upgrades a version 10 database: library entries and installed packs reach pack format 2', async () => {
    const homebrew = [homebrewItem('lantern', 1), homebrewItem('rope', 2, {}, 'homebrew-ours')];
    await seedLibrary(10, {
      campaigns: [],
      packEntries: libraryEntriesOf(testPack('test-book')).map(formatV1),
      homebrewPacks: [testHomebrewPack(), testHomebrewPack('homebrew-ours', 'Our Brew')],
      homebrew: homebrew.map(formatV1),
    });
    const shipped = shippedDatabase(10);
    const { entries, ...header } = testPackV1('test-book');
    await shipped.table('packs').add({ ...header, entryCount: 13, importedAt: 1 });
    shipped.close();

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(upgraded.verno).toBe(24);
    const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1);
    const rows = (await upgraded.packEntries.toArray()).sort(byId);
    expect(rows).toEqual(libraryEntriesOf(upgradePackV2(upgradePackV1({ ...header, entries }))).sort(byId));
    expect(rows.every((row) => row.entry.effects.length === 0)).toBe(true);
    expect(rows.find((row) => row.type === 'class')?.entry).toMatchObject({ progression: CLASS_DEFAULTS.fighter });
    expect(rows.find((row) => row.type === 'race')?.entry).toMatchObject({ size: null });
    expect(rows.find((row) => row.type === 'item')?.entry).toMatchObject({ weapon: null, armor: null });
    expect((await upgraded.homebrewEntries.toArray()).sort(byId)).toEqual([...homebrew].sort(byId));
    expect(await upgraded.packs.get('test-book')).toEqual({
      ...header,
      formatVersion: PACK_FORMAT_VERSION,
      entryCount: 13,
      importedAt: 1,
    });
    upgraded.close();
  });

  it('upgrades a version 11 database: characters and drafts become manual, items get gear fields, campaigns level by milestone', async () => {
    const played: CharacterV5 = {
      ...v3Character('h1', 'a', 1_500),
      ...NO_PLAY,
      spells: [
        { id: 's1', name: 'Bless', level: 1, prepared: true, alwaysPrepared: false, concentration: true, ritual: false, notes: '', libraryRef: null },
      ],
      resources: [{ id: 'r1', name: 'Ki', max: 4, used: 1, pool: true, recovery: { on: 'shortRest', amount: { kind: 'all' } } }],
    };
    const draft = newDraft({ id: 'd1', campaignId: 'a', now: 2_000 });
    const rope = item('rope', 'a', { kind: 'character', id: 'h1' });
    const shipped = shippedDatabase(11);
    await shipped.table('campaigns').bulkAdd(upgradedCampaigns.map((campaign) => without(campaign, ['levelling'])));
    await shipped.table('characters').add(played);
    await shipped.table('drafts').add(without(draft, ['build']));
    await shipped.table('items').add(withoutGear(rope));
    shipped.close();

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(upgraded.verno).toBe(24);
    expect(await upgraded.campaigns.orderBy('createdAt').toArray()).toEqual(currentCampaigns);
    expect(await upgraded.characters.toArray()).toEqual([
      {
        ...played,
        ...NO_BUILD,
        spells: played.spells.map((spell) => ({ ...spell, source: null, countsFor: null })),
        resources: played.resources.map((resource) => ({ ...resource, source: null })),
      },
    ]);
    expect(await upgraded.drafts.toArray()).toEqual([draft]);
    expect(await upgraded.items.toArray()).toEqual([rope]);
    upgraded.close();
  });

  it('keeps the build, gear and levelling version 11 rows already have, so the upgrade can run twice', async () => {
    const automated: Character = {
      ...v3Character('h1', 'a', 1_500),
      ...NO_PLAY,
      ...NO_BUILD,
      xp: 300,
      spells: [
        { id: 's1', name: 'Bless', level: 1, prepared: true, alwaysPrepared: false, concentration: true, ritual: false, notes: '', libraryRef: null, source: 'x#1', countsFor: null },
      ],
    };
    const equipped = { ...item('sword', 'a', { kind: 'character', id: 'h1' }), equipped: true, needsAttunement: true };
    const xpCampaign: Campaign = { id: 'a', name: 'A', ...PACK_DEFAULTS, levelling: 'xp', createdAt: 1, updatedAt: 2 };
    const shipped = shippedDatabase(11);
    await shipped.table('campaigns').add(xpCampaign);
    await shipped.table('characters').add(automated);
    await shipped.table('items').add(equipped);
    shipped.close();

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(await upgraded.campaigns.toArray()).toEqual([phbOn(xpCampaign)]);
    expect(await upgraded.characters.toArray()).toEqual([automated]);
    expect(await upgraded.items.toArray()).toEqual([equipped]);
    upgraded.close();
  });

  it('upgrades a version 12 database: items keep no uses yet, and kept uses stay', async () => {
    const wand = { ...item('wand', 'a', { kind: 'character', id: 'h1' }), chargesUsed: 2 };
    const cloak = { ...item('cloak', 'a', { kind: 'character', id: 'h1' }), usesKept: { daily: 1 } };
    const shipped = shippedDatabase(12);
    await shipped.table('items').bulkAdd([without(wand, ['usesKept', 'madeFor']), without(cloak, ['madeFor'])]);
    shipped.close();

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(upgraded.verno).toBe(24);
    expect(await upgraded.items.orderBy('id').toArray()).toEqual([cloak, wand]);
    upgraded.close();
  });

  it('upgrades a version 13 database: characters and their level-up snapshots are in no state, and states stay', async () => {
    const raging: Character = { ...v3Character('h1', 'a', 1_500), ...NO_PLAY, ...NO_BUILD, states: ['x:feature:rage#raging'] };
    const { states, statePicks, ...before } = { ...v3Character('h2', 'a', 2_500), ...NO_PLAY, ...NO_BUILD };
    const levelled = { ...before, lastLevelUp: { before, level: 2, at: 5 } };
    const shipped = shippedDatabase(13);
    await shipped.table('characters').bulkAdd([without(raging, ['statePicks']), levelled]);
    shipped.close();

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(states).toEqual([]);
    expect(statePicks).toEqual({});
    expect(await upgraded.characters.orderBy('id').toArray()).toEqual([
      raging,
      { ...before, states: [], statePicks: {}, lastLevelUp: { before: { ...before, states: [], statePicks: {} }, level: 2, at: 5 } },
    ]);
    upgraded.close();
  });

  it('upgrades a version 14 database: characters and their level-up snapshots have no state picks, and picks stay', async () => {
    const guised: Character = {
      ...v3Character('h1', 'a', 1_500),
      ...NO_PLAY,
      ...NO_BUILD,
      states: ['x:feature:guise#guise'],
      statePicks: { 'x:feature:guise#guise': 'guise-spring' },
    };
    const { statePicks, ...before } = { ...v3Character('h2', 'a', 2_500), ...NO_PLAY, ...NO_BUILD, states: ['x:feature:rage#raging'] };
    const levelled = { ...before, lastLevelUp: { before, level: 2, at: 5 } };
    const shipped = shippedDatabase(14);
    await shipped.table('characters').bulkAdd([guised, levelled]);
    shipped.close();

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(statePicks).toEqual({});
    expect(await upgraded.characters.orderBy('id').toArray()).toEqual([
      guised,
      { ...before, statePicks: {}, lastLevelUp: { before: { ...before, statePicks: {} }, level: 2, at: 5 } },
    ]);
    upgraded.close();
  });

  it('upgrades a version 15 database: spells and their level-up snapshots count for the class the rules pick, and a chosen class stays', async () => {
    const bless: Spell = {
      id: 's1',
      name: 'Bless',
      level: 1,
      prepared: true,
      alwaysPrepared: false,
      concentration: true,
      ritual: false,
      notes: '',
      libraryRef: null,
      source: null,
      countsFor: null,
    };
    const cure: Spell = { ...bless, id: 's2', name: 'Cure Wounds', countsFor: 'srd-5.1:class:cleric' };
    const chosen: Character = { ...v3Character('h1', 'a', 1_500), ...NO_PLAY, ...NO_BUILD, spells: [cure] };
    const before = { ...v3Character('h2', 'a', 2_500), ...NO_PLAY, ...NO_BUILD, spells: [bless, cure] };
    const { lastLevelUp, ...withoutSnapshot } = before;
    const stored = { ...before, spells: [without(bless, ['countsFor']), cure] };
    const levelled = { ...stored, lastLevelUp: { before: without(stored, ['lastLevelUp']), level: 2, at: 5 } };
    const spellless: Character = { ...v3Character('h3', 'a', 3_500), ...NO_PLAY, ...NO_BUILD };
    const shipped = shippedDatabase(15);
    await shipped.table('characters').bulkAdd([chosen, levelled, spellless]);
    shipped.close();

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(lastLevelUp).toBeNull();
    expect(upgraded.verno).toBe(24);
    expect(await upgraded.characters.orderBy('id').toArray()).toEqual([
      chosen,
      { ...before, lastLevelUp: { before: withoutSnapshot, level: 2, at: 5 } },
      spellless,
    ]);
    upgraded.close();
  });

  it('upgrades a version 16 database: draft builds take the default equip ticks, and ticks and manual drafts stay', async () => {
    const manual = newDraft({ id: 'd1', campaignId: 'a', now: 1_000 });
    const automated: Draft = { ...newDraft({ id: 'd2', campaignId: 'a', now: 2_000 }), build: emptyDraftBuild() };
    const ticked: Draft = { ...newDraft({ id: 'd3', campaignId: 'a', now: 3_000 }), build: { ...emptyDraftBuild(), equipAtStart: { 'class:fixed.0.0': false } } };
    const shipped = shippedDatabase(16);
    await shipped.table('drafts').bulkAdd([manual, { ...automated, build: without(emptyDraftBuild(), ['equipAtStart']) }, ticked]);
    shipped.close();

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(upgraded.verno).toBe(24);
    expect(await upgraded.drafts.orderBy('id').toArray()).toEqual([manual, automated, ticked]);
    upgraded.close();
  });

  it('upgrades a version 17 database: items are made for no state, and marked armour stays', async () => {
    const plate: Item = {
      ...item('plate', 'a', { kind: 'character', id: 'h1' }),
      gear: { weapon: null, armor: { category: 'heavy', base: 18, dexBonus: false, maxDex: null, strength: 15, stealthDisadvantage: true, bonus: 0 } },
      madeFor: ['srd-5.1:feature:dragon-wings#wings'],
    };
    const rope = item('rope', 'a', { kind: 'character', id: 'h1' });
    const shipped = shippedDatabase(17);
    await shipped.table('items').bulkAdd([plate, without(rope, ['madeFor'])]);
    shipped.close();

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(upgraded.verno).toBe(24);
    expect(await upgraded.items.orderBy('id').toArray()).toEqual([plate, rope]);
    upgraded.close();
  });

  it('upgrades a version 18 database: characters and their level-up snapshots have no extra slots, and extra slots stay', async () => {
    const font: Character = { ...v3Character('h1', 'a', 1_500), ...NO_PLAY, ...NO_BUILD, extraSlots: [0, 0, 1, 0, 0, 0, 0, 0, 0] };
    const { extraSlots, ...before } = { ...v3Character('h2', 'a', 2_500), ...NO_PLAY, ...NO_BUILD };
    const levelled = { ...before, lastLevelUp: { before, level: 2, at: 5 } };
    const shipped = shippedDatabase(18);
    await shipped.table('characters').bulkAdd([font, levelled]);
    shipped.close();

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(extraSlots).toEqual(NO_PLAY.extraSlots);
    expect(upgraded.verno).toBe(24);
    expect(await upgraded.characters.orderBy('id').toArray()).toEqual([
      font,
      { ...before, extraSlots, lastLevelUp: { before: { ...before, extraSlots }, level: 2, at: 5 } },
    ]);
    upgraded.close();
  });

  it("upgrades a version 19 database: a stored spell's attack or save moves out of its damage, other rows stay", async () => {
    const packRows = libraryEntriesOf(testPack('test-book'));
    const fireball = packRows.find((row) => row.type === 'spell');
    if (fireball === undefined) {
      throw new Error('The test pack has a spell.');
    }
    const rolls = [{ type: 'fire', atSlotLevel: { 3: '8d6' } }];
    const bolt = { ...fireball, id: 'homebrew:spell:bolt', packId: HOMEBREW_PACK_ID, createdAt: 1, updatedAt: 1 };
    const lantern = homebrewItem('lantern', 1);
    const shipped = shippedDatabase(19);
    await shipped.table('packEntries').bulkAdd(packRows.map((row) => (row === fireball ? { ...row, entry: { ...row.entry, damage: { save: 'dex', rolls } } } : row)));
    await shipped.table('homebrewEntries').bulkAdd([{ ...bolt, entry: { ...bolt.entry, damage: { attack: 'ranged', rolls } } }, lantern]);
    shipped.close();

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(upgraded.verno).toBe(24);
    const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1);
    expect((await upgraded.packEntries.toArray()).sort(byId)).toEqual(
      packRows.map((row) => (row === fireball ? { ...row, entry: { ...row.entry, save: { ability: 'dex' }, damage: { rolls } } } : row)).sort(byId),
    );
    expect((await upgraded.homebrewEntries.toArray()).sort(byId)).toEqual(
      [{ ...bolt, entry: { ...bolt.entry, attack: 'ranged', damage: { rolls } } }, lantern].sort(byId),
    );
    upgraded.close();
  });

  it('upgrades a version 20 database: campaigns let darts share one roll, a choice already stored stays', async () => {
    const each: Campaign = { id: 'a', name: 'A', ...PACK_DEFAULTS, rollEachDart: true, createdAt: 1, updatedAt: 2 };
    const { rollEachDart, ...before } = { ...each, id: 'b', name: 'B' };
    const shipped = shippedDatabase(20);
    await shipped.table('campaigns').bulkAdd([each, before]);
    shipped.close();

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(rollEachDart).toBe(true);
    expect(upgraded.verno).toBe(24);
    expect(await upgraded.campaigns.orderBy('id').toArray()).toEqual([each, { ...before, rollEachDart: false }].map(phbOn));
    upgraded.close();
  });

  it('upgrades a version 21 database: characters and their level-up snapshots are in no form, a form pool stays, and companions start empty', async () => {
    const inForm: Character = { ...v3Character('h1', 'a', 1_500), ...NO_PLAY, ...NO_BUILD, formHitPoints: { current: 19 } };
    const { formHitPoints, ...before } = { ...v3Character('h2', 'a', 2_500), ...NO_PLAY, ...NO_BUILD };
    const levelled = { ...before, lastLevelUp: { before, level: 2, at: 5 } };
    const shipped = shippedDatabase(21);
    await shipped.table('characters').bulkAdd([inForm, levelled]);
    shipped.close();

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(formHitPoints).toBeNull();
    expect(upgraded.verno).toBe(24);
    expect(await upgraded.characters.orderBy('id').toArray()).toEqual([
      inForm,
      { ...before, formHitPoints, lastLevelUp: { before: { ...before, formHitPoints }, level: 2, at: 5 } },
    ]);
    expect(await upgraded.companions.count()).toBe(0);
    upgraded.close();
  });

  it('upgrades a version 22 database: characters and their level-up snapshots have no recent forms, a list stored stays', async () => {
    const shifted: Character = { ...v3Character('h1', 'a', 1_500), ...NO_PLAY, ...NO_BUILD, recentForms: ['wolf', 'brown-bear'] };
    const { recentForms, ...before } = { ...v3Character('h2', 'a', 2_500), ...NO_PLAY, ...NO_BUILD };
    const levelled = { ...before, lastLevelUp: { before, level: 2, at: 5 } };
    const shipped = shippedDatabase(22);
    await shipped.table('characters').bulkAdd([shifted, levelled]);
    shipped.close();

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(recentForms).toEqual([]);
    expect(upgraded.verno).toBe(24);
    expect(await upgraded.characters.orderBy('id').toArray()).toEqual([
      shifted,
      { ...before, recentForms, lastLevelUp: { before: { ...before, recentForms }, level: 2, at: 5 } },
    ]);
    upgraded.close();
  });

  it('upgrades a version 23 database: the PHB is on in every campaign, a campaign that has it stays', async () => {
    const off: Campaign = { id: 'a', name: 'A', ...PACK_DEFAULTS, packIds: ['test-book'], rollEachDart: false, createdAt: 1, updatedAt: 2 };
    const on: Campaign = { ...off, id: 'b', name: 'B', packIds: ['phb-2014', 'test-book'] };
    const shipped = shippedDatabase(23);
    await shipped.table('campaigns').bulkAdd([off, on]);
    shipped.close();

    const upgraded = new GeferaDb();
    await upgraded.open();

    expect(upgraded.verno).toBe(24);
    expect(await upgraded.campaigns.orderBy('id').toArray()).toEqual([{ ...off, packIds: ['test-book', 'phb-2014'] }, on]);
    upgraded.close();
  });

  it('answers a query on the companion indexes', async () => {
    const database = new GeferaDb();
    const fields = companionFields();
    const companion = (id: string, characterId: string, campaignId: string, now: number) =>
      newCompanion({ id, owner: { id: characterId, campaignId }, fields, now });
    await database.companions.bulkAdd([
      companion('co2', 'h1', 'a', 20),
      companion('co1', 'h1', 'a', 10),
      companion('co3', 'h2', 'a', 5),
      companion('co4', 'h3', 'b', 1),
    ]);
    const between = (index: string, key: string) =>
      database.companions.where(index).between([key, Dexie.minKey], [key, Dexie.maxKey]).primaryKeys();

    expect(await between('[characterId+createdAt]', 'h1')).toEqual(['co1', 'co2']);
    expect(await between('[campaignId+createdAt]', 'a')).toEqual(['co3', 'co1', 'co2']);
    database.close();
  });

  it('answers a query on the pack and homebrew indexes', async () => {
    const database = new GeferaDb();
    await database.packEntries.bulkAdd([...libraryEntriesOf(testPack('one')), ...libraryEntriesOf(testPack('two'))]);
    await database.homebrewEntries.bulkAdd([homebrewItem('lantern', 1), homebrewItem('compass', 1)]);

    expect(await database.packEntries.where('packId').equals('two').count()).toBe(14);
    expect(await database.packEntries.where('[packId+type]').equals(['one', 'spell']).primaryKeys()).toEqual([
      'one:spell:fireball',
    ]);
    expect(await database.homebrewEntries.where('type').equals('magic-item').primaryKeys()).toEqual([
      'homebrew:magic-item:compass',
      'homebrew:magic-item:lantern',
    ]);
    await database.homebrewEntries.add(homebrewItem('rope', 1, {}, 'homebrew-ours'));
    expect(await database.homebrewEntries.where('packId').equals('homebrew-ours').primaryKeys()).toEqual([
      'homebrew-ours:magic-item:rope',
    ]);
    database.close();
  });

  it('answers a query on each new index', async () => {
    const database = new GeferaDb();
    await database.items.bulkAdd([
      item('box', 'a', { kind: 'character', id: 'h1' }, true),
      item('rope', 'a', { kind: 'container', id: 'box' }),
      item('torch', 'a', { kind: 'character', id: 'h1' }),
      item('anchor', 'b', { kind: 'place', id: 'ship' }),
    ]);
    const name = validName('Inn');
    await database.places.bulkAdd([
      newPlace({ id: 'p2', campaignId: 'a', name, now: 20 }),
      newPlace({ id: 'p1', campaignId: 'a', name, now: 10 }),
      newPlace({ id: 'p3', campaignId: 'b', name, now: 5 }),
    ]);
    await database.partyMembers.bulkAdd([
      newPartyMember({ id: 'm2', campaignId: 'a', name, now: 20 }),
      newPartyMember({ id: 'm1', campaignId: 'a', name, now: 10 }),
      newPartyMember({ id: 'm3', campaignId: 'b', name, now: 5 }),
    ]);
    const note = (id: string, campaignId: string, about: Parameters<typeof newNote>[0]['about'], now: number) =>
      newNote({ id, campaignId, about, title: '', text: 'Text', now });
    await database.notes.bulkAdd([
      note('n1', 'a', { kind: 'campaign' }, 10),
      note('n2', 'a', { kind: 'place', id: 'p1' }, 30),
      note('n3', 'a', { kind: 'session', date: '2026-12-05' }, 20),
      note('n4', 'b', { kind: 'place', id: 'p3' }, 5),
    ]);
    const ofA = (table: 'places' | 'partyMembers' | 'notes') =>
      database
        .table<{ id: string }>(table)
        .where('[campaignId+createdAt]')
        .between(['a', Dexie.minKey], ['a', Dexie.maxKey])
        .primaryKeys();

    expect(await database.items.where('campaignId').equals('a').primaryKeys()).toEqual(['box', 'rope', 'torch']);
    expect(await database.items.where('[holder.kind+holder.id]').equals(['character', 'h1']).primaryKeys()).toEqual([
      'box',
      'torch',
    ]);
    expect(await database.items.where('[holder.kind+holder.id]').equals(['container', 'box']).primaryKeys()).toEqual([
      'rope',
    ]);
    expect(await ofA('places')).toEqual(['p1', 'p2']);
    expect(await ofA('partyMembers')).toEqual(['m1', 'm2']);
    expect(await ofA('notes')).toEqual(['n1', 'n3', 'n2']);
    expect(await database.notes.where('[about.kind+about.id]').equals(['place', 'p1']).primaryKeys()).toEqual(['n2']);
    expect(await database.notes.where('[about.kind+about.id]').between(['', ''], ['\uffff', '\uffff']).count()).toBe(2);
    database.close();
  });

  it('answers a query on the drafts index', async () => {
    const database = new GeferaDb();
    await database.drafts.bulkAdd([
      newDraft({ id: 'd2', campaignId: 'a', now: 20 }),
      newDraft({ id: 'd1', campaignId: 'a', now: 10 }),
      newDraft({ id: 'd3', campaignId: 'b', now: 5 }),
    ]);

    const ids = (
      await database.drafts.where('[campaignId+createdAt]').between(['a', Dexie.minKey], ['a', Dexie.maxKey]).toArray()
    ).map((draft) => draft.id);

    expect(ids).toEqual(['d1', 'd2']);
    database.close();
  });
});
