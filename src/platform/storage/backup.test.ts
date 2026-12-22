import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseBackup, serializeBackup, type BackupData } from '@/domain/backup';
import type { Campaign } from '@/domain/campaign';
import { newAlly, type Ally } from '@/domain/ally';
import { newCompanion, type Companion } from '@/domain/companion';
import { emptyBuildFields, newCharacter, type Character } from '@/domain/character';
import { noCoins } from '@/domain/coins';
import { newDraft, type Draft } from '@/domain/draft';
import type { Holder, Item } from '@/domain/inventory';
import type { Note } from '@/domain/note';
import { newPartyMember, type PartyMember } from '@/domain/party';
import type { PackFile } from '@/domain/pack';
import { newPlace, type Place } from '@/domain/place';
import { homebrewItem, testHomebrewPack, testPack } from '@/domain/testPacks';
import { importBackup, readAllForBackup } from './backup';
import { db } from './db';
import { installPack } from './packs';
import { allyFields, companionFields, validName } from './testHelpers';

afterEach(async () => {
  vi.useRealTimers();
  await db.delete({ disableAutoOpen: false });
});

function campaign(id: string, updatedAt: number, name = id): Campaign {
  return { id, name, packIds: ['srd-5.1'], optionalRules: [], levelling: 'milestone', rollEachDart: false, createdAt: 1, updatedAt };
}

function character(id: string, campaignId: string, updatedAt: number, name = id): Character {
  const base = newCharacter({ id, campaignId, name: validName(name), now: 1 });
  return {
    ...base,
    race: 'Half-elf',
    classes: [
      { name: 'Cleric', level: 3 },
      { name: 'Rogue', level: 2 },
    ],
    abilityScores: { str: 8, dex: 14, con: 12, int: 10, wis: 18, cha: 30 },
    saveProficiencies: { str: false, dex: true, con: false, int: false, wis: true, cha: false },
    skills: { ...base.skills, stealth: 'expertise', medicine: 'proficient' },
    hitPoints: { current: 7, max: 31, temporary: 4 },
    armorClass: 16,
    speed: 25,
    proficiencies: {
      tools: [{ name: "Thieves' tools", proficiency: 'expertise', ability: 'dex' }],
      languages: ['Common', 'Elvish'],
      armor: [],
      weapons: ['Rapiers'],
    },
    attunementLimit: 4,
    coins: { ...noCoins(), gp: 12 },
    updatedAt,
  };
}

function place(id: string, campaignId: string, updatedAt: number): Place {
  return { ...newPlace({ id, campaignId, name: validName(`Place ${id}`), now: 1 }), coins: { ...noCoins(), sp: 3 }, updatedAt };
}

function item(id: string, holder: Holder, updatedAt: number, patch: Partial<Item> = {}): Item {
  return {
    id,
    campaignId: 'c1',
    holder,
    name: id,
    quantity: 1,
    weightHundredths: 100,
    value: { amount: 2, coin: 'sp' },
    notes: '',
    needsAttunement: false,
    attuned: false,
    equipped: false,
    gear: null,
    chargesUsed: 0,
    usesKept: {},
    madeFor: [],
    isContainer: false,
    contentsWeightless: false,
    libraryRef: null,
    createdAt: 1,
    updatedAt,
    ...patch,
  };
}

function partyMember(id: string, updatedAt: number): PartyMember {
  return { ...newPartyMember({ id, campaignId: 'c1', name: validName(`Member ${id}`), now: 1 }), armorClass: 15, updatedAt };
}

function note(id: string, about: Note['about'], updatedAt: number): Note {
  return { id, campaignId: 'c1', title: '', text: `Note ${id}`, about, createdAt: 1, updatedAt };
}

const EMPTY: BackupData = {
  campaigns: [],
  characters: [],
  drafts: [],
  items: [],
  places: [],
  partyMembers: [],
  notes: [],
  allies: [],
  companions: [],
  packs: [],
  homebrewPacks: [],
  homebrew: [],
};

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

const PLAYED = {
  hitPoints: { current: 0, max: 31, temporary: 0 },
  spells: [
    {
      id: 's1',
      name: 'Bless',
      level: 1,
      prepared: true,
      alwaysPrepared: false,
      concentration: true,
      ritual: false,
      notes: 'Up to 3 creatures',
      libraryRef: null,
      source: null,
      countsFor: null,
    },
  ],
  spellSlots: NO_PLAY.spellSlots.map((slot, index) => (index === 0 ? { max: 4, used: 2 } : slot)),
  pactSlots: { count: 2, level: 3, used: 1 },
  resources: [
    {
      id: 'r1',
      name: 'Channel Divinity',
      max: 2,
      used: 1,
      pool: false,
      source: null,
      recovery: { on: 'shortRest', amount: { kind: 'all' } },
    },
    {
      id: 'r2',
      name: 'Wand of magic missiles',
      max: 7,
      used: 3,
      pool: true,
      source: null,
      recovery: { on: 'dawn', amount: { kind: 'entered' } },
    },
  ],
  hitDice: { ...NO_PLAY.hitDice, d8: { max: 5, used: 2 } },
  deathSaves: { successes: 1, failures: 2 },
  conditions: ['unconscious'],
  exhaustion: 1,
  concentration: 'Bless',
} satisfies Partial<Character>;

function ally(id: string, updatedAt: number, patch: Partial<Ally> = {}): Ally {
  return {
    ...newAlly({ id, campaignId: 'c1', fields: allyFields(`Ally ${id}`), now: 1 }),
    updatedAt,
    ...patch,
  };
}

function companion(id: string, updatedAt: number, patch: Partial<Companion> = {}): Companion {
  return {
    ...newCompanion({ id, owner: { id: 'h1', campaignId: 'c1' }, fields: companionFields(), now: 1 }),
    updatedAt,
    ...patch,
  };
}

async function seedAll(data: Partial<BackupData>) {
  const all = { ...EMPTY, ...data };
  await db.campaigns.bulkPut([...all.campaigns]);
  await db.characters.bulkPut([...all.characters]);
  await db.drafts.bulkPut([...all.drafts]);
  await db.items.bulkPut([...all.items]);
  await db.places.bulkPut([...all.places]);
  await db.partyMembers.bulkPut([...all.partyMembers]);
  await db.notes.bulkPut([...all.notes]);
  await db.allies.bulkPut([...all.allies]);
  await db.companions.bulkPut([...all.companions]);
  for (const pack of all.packs) {
    await installPack(pack, null);
  }
  await db.homebrewPacks.bulkPut([...all.homebrewPacks]);
  await db.homebrewEntries.bulkPut([...all.homebrew]);
}

function fullBackupOf(data: Partial<BackupData>) {
  const parsed = parseBackup(serializeBackup({ ...EMPTY, ...data }, 100));
  if (!parsed.ok) {
    throw new Error('Backup should parse.');
  }
  return parsed.backup;
}

function draft(id: string, campaignId: string, updatedAt: number, name = ''): Draft {
  return {
    ...newDraft({ id, campaignId, now: 1 }),
    name,
    classes: [{ name: 'Wizard', level: null }],
    abilityScores: { str: null, dex: 14, con: null, int: 18, wis: null, cha: null },
    hitPoints: { max: 12 },
    updatedAt,
  };
}

const PACK_FIELDS = ['packIds', 'optionalRules', 'levelling', 'rollEachDart'];
const BUILD_KEYS = Object.keys(emptyBuildFields());
const GEAR_KEYS = ['equipped', 'gear', 'chargesUsed', 'usesKept', 'madeFor'];
const NO_BUILD = emptyBuildFields();

function withoutLaterFields(record: object, keys: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(Object.entries(record).filter(([key]) => !keys.includes(key)));
}

async function seed(campaigns: Campaign[], characters: Character[], drafts: Draft[] = []) {
  await db.campaigns.bulkPut(campaigns);
  await db.characters.bulkPut(characters);
  await db.drafts.bulkPut(drafts);
}

function backupOf(campaigns: Campaign[], characters: Character[], drafts: Draft[] = []) {
  return fullBackupOf({ campaigns, characters, drafts });
}

describe('backup round trip', () => {
  it('restores every record type exactly as exported', async () => {
    const data: BackupData = {
      campaigns: [campaign('c1', 5)],
      characters: [{ ...character('h1', 'c1', 7), ...PLAYED, formHitPoints: { current: 20 } }],
      drafts: [draft('d1', 'c1', 9)],
      items: [
        item('box', { kind: 'character', id: 'h1' }, 3, { isContainer: true, contentsWeightless: true }),
        item('rope', { kind: 'container', id: 'box' }, 3, { notes: '50 feet' }),
        item('ring', { kind: 'character', id: 'h1' }, 3, { needsAttunement: true, attuned: true }),
        item('barrel', { kind: 'place', id: 'p1' }, 3, { quantity: 4 }),
      ],
      places: [place('p1', 'c1', 4)],
      partyMembers: [
        partyMember('m1', 2),
        { ...partyMember('m2', 2), hitPoints: { current: 5, max: 20 }, conditions: ['poisoned', 'prone'] },
      ],
      notes: [
        note('n1', { kind: 'campaign' }, 1),
        note('n2', { kind: 'session', date: '2026-12-05' }, 1),
        note('n3', { kind: 'place', id: 'p1' }, 1),
        note('n4', { kind: 'item', id: 'rope' }, 1),
        note('n5', { kind: 'partyMember', id: 'm1' }, 1),
        note('n6', { kind: 'character', id: 'h1' }, 1),
      ],
      allies: [ally('a1', 3), ally('a2', 4, { setAside: true, conditions: ['frightened'], attacks: [], about: 'Gone home.' })],
      companions: [
        companion('co1', 3),
        companion('co2', 4, {
          setAside: true,
          hitPoints: { current: 3, max: 11, temporary: 1 },
          conditions: ['prone'],
          actionUses: { Howl: 1 },
          formNames: [{ form: 'srd-5.1:creature:owl', name: 'Hoothoot' }],
        }),
      ],
      packs: [testPack('a-pack', 2), testPack('b-pack', 1)],
      homebrewPacks: [testHomebrewPack(), testHomebrewPack('homebrew-ours', 'Our Brew', 2)],
      homebrew: [
        homebrewItem('lantern', 3),
        homebrewItem('compass', 4, { charges: null, rarity: 'rare' }),
        homebrewItem('lantern', 5, {}, 'homebrew-ours'),
      ],
    };
    await seedAll(data);

    const text = serializeBackup(await readAllForBackup(), 100);
    await Promise.all(db.tables.map((table) => table.clear()));
    const parsed = parseBackup(text);
    if (!parsed.ok) {
      throw new Error('Backup should parse.');
    }
    const counts = await importBackup(parsed.backup);

    expect(counts).toEqual({ added: 27, updated: 0 });
    expect(await readAllForBackup()).toEqual({
      campaigns: data.campaigns,
      characters: data.characters,
      drafts: data.drafts,
      items: [...data.items].sort((a, b) => a.id.localeCompare(b.id)),
      places: data.places,
      partyMembers: data.partyMembers,
      notes: data.notes,
      allies: data.allies,
      companions: data.companions,
      packs: data.packs,
      homebrewPacks: data.homebrewPacks,
      homebrew: [...data.homebrew].sort((a, b) => a.id.localeCompare(b.id)),
    });
  });

  it('restores exactly what was exported, with a draft and an archived character', async () => {
    const campaigns = [campaign('c1', 5), campaign('c2', 6)];
    const characters = [{ ...character('h1', 'c1', 7), archived: true }, character('h2', 'c2', 8)];
    const drafts = [draft('d1', 'c1', 9)];
    await seed(campaigns, characters, drafts);

    const text = serializeBackup(await readAllForBackup(), 100);
    await Promise.all(db.tables.map((table) => table.clear()));
    const parsed = parseBackup(text);
    if (!parsed.ok) {
      throw new Error('Backup should parse.');
    }
    const counts = await importBackup(parsed.backup);

    expect(counts).toEqual({ added: 5, updated: 0 });
    expect(await db.campaigns.orderBy('id').toArray()).toEqual(campaigns);
    expect(await db.characters.orderBy('id').toArray()).toEqual(characters);
    expect(await db.drafts.toArray()).toEqual(drafts);
  });
});

describe('importBackup', () => {
  it('merges by updatedAt, deletes nothing and keeps every character with its campaign', async () => {
    await seed(
      [campaign('c1', 10, 'device c1'), campaign('c2', 1, 'device c2'), campaign('only-device', 1)],
      [
        character('h1', 'c1', 10, 'device h1'),
        character('h2', 'c2', 1, 'device h2'),
        character('h3', 'only-device', 1),
      ],
    );

    const counts = await importBackup(
      backupOf(
        [campaign('c1', 5, 'backup c1'), campaign('c2', 9, 'backup c2'), campaign('new', 1)],
        [character('h1', 'c1', 5, 'backup h1'), character('h2', 'c2', 9, 'backup h2'), character('h4', 'new', 1)],
      ),
    );

    expect(counts).toEqual({ added: 2, updated: 2 });
    const campaigns = await db.campaigns.toArray();
    const characters = await db.characters.toArray();
    expect(campaigns.map((c) => [c.id, c.name]).sort()).toEqual([
      ['c1', 'device c1'],
      ['c2', 'backup c2'],
      ['new', 'new'],
      ['only-device', 'only-device'],
    ]);
    expect(characters.map((c) => [c.id, c.name]).sort()).toEqual([
      ['h1', 'device h1'],
      ['h2', 'backup h2'],
      ['h3', 'h3'],
      ['h4', 'h4'],
    ]);
    const campaignIds = new Set(campaigns.map((c) => c.id));
    expect(characters.every((c) => campaignIds.has(c.campaignId))).toBe(true);
  });

  it('keeps the device record on a tie and reports nothing changed', async () => {
    await seed([campaign('c1', 5, 'device')], []);

    expect(await importBackup(backupOf([campaign('c1', 5, 'backup')], []))).toEqual({ added: 0, updated: 0 });
    expect((await db.campaigns.get('c1'))?.name).toBe('device');
  });

  it('merges drafts by updatedAt and counts them', async () => {
    await seed([campaign('c1', 1)], [], [draft('d1', 'c1', 5, 'Device'), draft('d2', 'c1', 5, 'Device')]);

    const counts = await importBackup(
      backupOf(
        [campaign('c1', 1)],
        [],
        [draft('d1', 'c1', 9, 'Backup'), draft('d2', 'c1', 2, 'Backup'), draft('d3', 'c1', 1)],
      ),
    );

    expect(counts).toEqual({ added: 1, updated: 1 });
    expect((await db.drafts.orderBy('id').toArray()).map((d) => [d.id, d.name])).toEqual([
      ['d1', 'Backup'],
      ['d2', 'Device'],
      ['d3', ''],
    ]);
  });

  it('lets a finished character win over its draft on either side', async () => {
    await seed([campaign('c1', 1)], [character('finished-here', 'c1', 1)], [draft('finished-there', 'c1', 50)]);

    const counts = await importBackup(
      backupOf(
        [campaign('c1', 1)],
        [character('finished-there', 'c1', 2)],
        [draft('finished-here', 'c1', 50)],
      ),
    );

    expect(counts).toEqual({ added: 1, updated: 0 });
    expect(await db.drafts.count()).toBe(0);
    expect((await db.characters.orderBy('id').toArray()).map((c) => c.id)).toEqual(['finished-here', 'finished-there']);
  });

  it('imports a version 1 file into the database', async () => {
    const v1 = {
      format: 'gefera-backup',
      version: 1,
      exportedAt: 100,
      campaigns: [withoutLaterFields(campaign('c1', 5), PACK_FIELDS)],
      characters: [withoutLaterFields(character('h1', 'c1', 7), [
          'archived',
          'proficiencies',
          'attunementLimit',
          'coins',
          ...Object.keys(NO_PLAY),
          ...BUILD_KEYS,
        ])],
    };
    const parsed = parseBackup(JSON.stringify(v1));
    if (!parsed.ok) {
      throw new Error('Version 1 backup should parse.');
    }

    expect(await importBackup(parsed.backup)).toEqual({ added: 2, updated: 0 });
    expect(await db.campaigns.toArray()).toEqual([{ ...campaign('c1', 5), packIds: ['srd-5.1', 'phb-2014'] }]);
    expect(await db.characters.toArray()).toEqual([
      {
        ...character('h1', 'c1', 7),
        archived: false,
        proficiencies: { tools: [], languages: [], armor: [], weapons: [] },
        attunementLimit: 3,
        coins: noCoins(),
        ...NO_PLAY,
        ...NO_BUILD,
      },
    ]);
    expect(await db.drafts.count()).toBe(0);
  });

  it('imports a version 2 file into the database with the defaults of the new fields', async () => {
    await seedAll({ campaigns: [campaign('c1', 5)] });
    const hero = character('h1', 'c1', 7);
    const plan = draft('d1', 'c1', 9);
    const toolsV2 = [{ name: "Thieves' tools", proficiency: 'expertise' }];
    const tools = [{ name: "Thieves' tools", proficiency: 'expertise', ability: null }];
    const v2 = {
      format: 'gefera-backup',
      version: 2,
      exportedAt: 100,
      campaigns: [withoutLaterFields(campaign('c1', 5), PACK_FIELDS)],
      characters: [
        {
          ...withoutLaterFields(hero, ['attunementLimit', 'coins', ...Object.keys(NO_PLAY), ...BUILD_KEYS]),
          archived: true,
          proficiencies: { ...hero.proficiencies, tools: toolsV2 },
        },
      ],
      drafts: [
        {
          ...withoutLaterFields(plan, ['abilityMethod', 'pointBuyBudget', 'build']),
          proficiencies: { ...plan.proficiencies, tools: toolsV2 },
        },
      ],
    };
    const parsed = parseBackup(JSON.stringify(v2));
    if (!parsed.ok) {
      throw new Error('Version 2 backup should parse.');
    }

    expect(await importBackup(parsed.backup)).toEqual({ added: 2, updated: 0 });
    expect(await db.characters.toArray()).toEqual([
      {
        ...hero,
        archived: true,
        proficiencies: { ...hero.proficiencies, tools },
        attunementLimit: 3,
        coins: noCoins(),
        ...NO_PLAY,
        ...NO_BUILD,
      },
    ]);
    expect(await db.drafts.toArray()).toEqual([
      {
        ...plan,
        abilityMethod: 'manual',
        pointBuyBudget: 27,
        proficiencies: { ...plan.proficiencies, tools },
        build: null,
      },
    ]);
    expect(await db.items.count()).toBe(0);
  });

  it('imports a version 3 file into the database with empty play values and no conditions', async () => {
    const hero = character('h1', 'c1', 7);
    const member = partyMember('m1', 2);
    const v3 = {
      format: 'gefera-backup',
      version: 3,
      exportedAt: 100,
      campaigns: [withoutLaterFields(campaign('c1', 5), PACK_FIELDS)],
      characters: [withoutLaterFields(hero, [...Object.keys(NO_PLAY), ...BUILD_KEYS])],
      drafts: [],
      items: [withoutLaterFields(item('rope', { kind: 'character', id: 'h1' }, 3), ['libraryRef', ...GEAR_KEYS])],
      places: [],
      partyMembers: [withoutLaterFields(member, ['conditions'])],
      notes: [note('n1', { kind: 'partyMember', id: 'm1' }, 1)],
    };
    const parsed = parseBackup(JSON.stringify(v3));
    if (!parsed.ok) {
      throw new Error('Version 3 backup should parse.');
    }

    expect(await importBackup(parsed.backup)).toEqual({ added: 5, updated: 0 });
    expect(await db.characters.toArray()).toEqual([{ ...hero, ...NO_PLAY, ...NO_BUILD }]);
    expect(await db.items.toArray()).toEqual([item('rope', { kind: 'character', id: 'h1' }, 3)]);
    expect(await db.partyMembers.toArray()).toEqual([{ ...member, conditions: [] }]);
    expect(await db.allies.count()).toBe(0);
  });

  it('imports a version 4 file into the database with default packs and no library links', async () => {
    const hero = { ...character('h1', 'c1', 7), ...PLAYED };
    const rope = item('rope', { kind: 'character', id: 'h1' }, 3);
    const v4 = {
      format: 'gefera-backup',
      version: 4,
      exportedAt: 100,
      campaigns: [withoutLaterFields(campaign('c1', 5), PACK_FIELDS)],
      characters: [
        {
          ...withoutLaterFields(hero, [...BUILD_KEYS, 'states', 'statePicks', 'extraSlots', 'formHitPoints', 'recentForms']),
          spells: hero.spells.map((spell) => withoutLaterFields(spell, ['libraryRef', 'source', 'countsFor'])),
          resources: hero.resources.map((resource) => withoutLaterFields(resource, ['source'])),
        },
      ],
      drafts: [],
      items: [withoutLaterFields(rope, ['libraryRef', ...GEAR_KEYS])],
      places: [],
      partyMembers: [],
      notes: [],
      allies: [],
    };
    const parsed = parseBackup(JSON.stringify(v4));
    if (!parsed.ok) {
      throw new Error('Version 4 backup should parse.');
    }

    expect(await importBackup(parsed.backup)).toEqual({ added: 3, updated: 0 });
    expect(await db.campaigns.toArray()).toEqual([{ ...campaign('c1', 5), packIds: ['srd-5.1', 'phb-2014'] }]);
    expect(await db.characters.toArray()).toEqual([hero]);
    expect(await db.items.toArray()).toEqual([rope]);
    expect(await db.packs.count()).toBe(0);
    expect(await db.homebrewEntries.count()).toBe(0);
  });

  it('exports a pack whose stored header is still format 3, with its creatures, and reads it back as format 4', async () => {
    await installPack(testPack('older'), null);
    await db.packs.toCollection().modify((row) => {
      Object.assign(row, { formatVersion: 3 });
    });
    const exported = serializeBackup(await readAllForBackup(), 100);

    expect((JSON.parse(exported) as { packs: { formatVersion: number }[] }).packs.map((pack) => pack.formatVersion)).toEqual([3]);
    const parsed = parseBackup(exported);
    expect(parsed.ok && parsed.backup.packs).toEqual([testPack('older')]);
  });

  it('imports the PHB pack a backup carries like any pack, switched on where the backup has it on', async () => {
    const phb = testPack('phb-2014', 28);
    const counts = await importBackup(fullBackupOf({ campaigns: [{ ...campaign('c1', 5), packIds: ['phb-2014'] }], packs: [phb] }));

    expect(counts).toEqual({ added: 2, updated: 0 });
    expect(await db.packs.get('phb-2014')).toMatchObject({ version: 28, entryCount: 14 });
    expect(await db.campaigns.get('c1')).toMatchObject({ packIds: ['phb-2014'] });
    const parsed = parseBackup(serializeBackup(await readAllForBackup(), 200));
    expect(parsed.ok && parsed.backup.packs).toEqual([phb]);
  });

  it('merges packs by version: a new one is added, a higher one replaces the device copy and its entries', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(7_000);
    const renamed = (pack: PackFile, name: string): PackFile => ({ ...pack, name });
    await seedAll({ packs: [testPack('older', 1), testPack('same', 2), testPack('newer', 5)] });
    const upgraded = testPack('older', 2);
    upgraded.entries.spells = [];

    const counts = await importBackup(
      fullBackupOf({
        packs: [upgraded, renamed(testPack('same', 2), 'Backup'), renamed(testPack('newer', 4), 'Backup'), testPack('fresh')],
      }),
    );

    expect(counts).toEqual({ added: 1, updated: 1 });
    expect((await db.packs.orderBy('id').toArray()).map((pack) => [pack.id, pack.version, pack.name])).toEqual([
      ['fresh', 1, 'Test pack'],
      ['newer', 5, 'Test pack'],
      ['older', 2, 'Test pack'],
      ['same', 2, 'Test pack'],
    ]);
    expect(await db.packs.get('older')).toMatchObject({ entryCount: 13, importedAt: 7_000 });
    expect(await db.packEntries.get('older:spell:fireball')).toBeUndefined();
    expect(await db.packEntries.where('packId').equals('fresh').count()).toBe(14);
  });

  it('merges homebrew entries by updatedAt and counts them', async () => {
    await seedAll({
      homebrewPacks: [testHomebrewPack()],
      homebrew: [homebrewItem('lantern', 5), homebrewItem('compass', 5)],
    });
    const newerLantern = homebrewItem('lantern', 9, { rarity: 'rare' });

    const counts = await importBackup(
      fullBackupOf({
        homebrewPacks: [testHomebrewPack()],
        homebrew: [newerLantern, homebrewItem('compass', 2, { rarity: 'legendary' }), homebrewItem('rope', 1)],
      }),
    );

    expect(counts).toEqual({ added: 1, updated: 1 });
    expect(await db.homebrewEntries.orderBy('id').toArray()).toEqual([
      homebrewItem('compass', 5),
      newerLantern,
      homebrewItem('rope', 1),
    ]);
  });

  it('merges homebrew packs by updatedAt, adds a new one with its entries and counts them', async () => {
    await seedAll({
      homebrewPacks: [testHomebrewPack('homebrew', 'Homebrew', 5), testHomebrewPack('homebrew-mine', 'Mine', 5)],
    });

    const counts = await importBackup(
      fullBackupOf({
        homebrewPacks: [
          testHomebrewPack('homebrew', 'Old brew', 9),
          testHomebrewPack('homebrew-mine', 'Older', 2),
          testHomebrewPack('homebrew-ours', 'Ours', 1),
        ],
        homebrew: [homebrewItem('rope', 1, {}, 'homebrew-ours')],
      }),
    );

    expect(counts).toEqual({ added: 2, updated: 1 });
    expect(await db.homebrewPacks.orderBy('id').toArray()).toEqual([
      testHomebrewPack('homebrew', 'Old brew', 9),
      testHomebrewPack('homebrew-mine', 'Mine', 5),
      testHomebrewPack('homebrew-ours', 'Ours', 1),
    ]);
    expect(await db.homebrewEntries.toArray()).toEqual([homebrewItem('rope', 1, {}, 'homebrew-ours')]);
  });

  it('imports a version 5 file with homebrew as the Homebrew pack, switched on in its campaigns', async () => {
    const lantern = homebrewItem('lantern', 3);
    const format2 = ['effects', 'weapon', 'armor'];
    const v5 = {
      format: 'gefera-backup',
      version: 5,
      exportedAt: 100,
      campaigns: [withoutLaterFields(campaign('c1', 5), ['levelling', 'rollEachDart'])],
      characters: [],
      drafts: [],
      items: [],
      places: [],
      partyMembers: [],
      notes: [],
      allies: [],
      packs: [],
      homebrew: [
        { ...lantern, entry: Object.fromEntries(Object.entries(lantern.entry).filter(([key]) => !format2.includes(key))) },
      ],
    };
    const parsed = parseBackup(JSON.stringify(v5));
    if (!parsed.ok) {
      throw new Error('Version 5 backup should parse.');
    }

    expect(await importBackup(parsed.backup)).toEqual({ added: 3, updated: 0 });
    expect(await db.campaigns.toArray()).toEqual([{ ...campaign('c1', 5), packIds: ['srd-5.1', 'homebrew', 'phb-2014'] }]);
    expect(await db.homebrewPacks.toArray()).toEqual([
      { id: 'homebrew', name: 'Homebrew', createdAt: 100, updatedAt: 100 },
    ]);
    expect(await db.homebrewEntries.toArray()).toEqual([lantern]);
  });

  it('merges allies by updatedAt and counts them', async () => {
    await seedAll({
      campaigns: [campaign('c1', 1)],
      allies: [ally('a1', 5, { about: 'Device' }), ally('a2', 5, { about: 'Device' })],
    });

    const counts = await importBackup(
      fullBackupOf({
        campaigns: [campaign('c1', 1)],
        allies: [ally('a1', 9, { about: 'Backup', setAside: true }), ally('a2', 2, { about: 'Backup' }), ally('a3', 1)],
      }),
    );

    expect(counts).toEqual({ added: 1, updated: 1 });
    expect((await db.allies.orderBy('id').toArray()).map((entry) => [entry.id, entry.about, entry.setAside])).toEqual([
      ['a1', 'Backup', true],
      ['a2', 'Device', false],
      ['a3', '', false],
    ]);
  });

  it('merges companions by updatedAt and counts them', async () => {
    const owner = [campaign('c1', 1)];
    const characters = [character('h1', 'c1', 1)];
    await seedAll({ campaigns: owner, characters, companions: [companion('co1', 5), companion('co2', 5)] });

    const counts = await importBackup(
      fullBackupOf({
        campaigns: owner,
        characters,
        companions: [companion('co1', 9, { setAside: true }), companion('co2', 2, { exhaustion: 3 }), companion('co3', 1)],
      }),
    );

    expect(counts).toEqual({ added: 1, updated: 1 });
    expect((await db.companions.orderBy('id').toArray()).map((entry) => [entry.id, entry.setAside, entry.exhaustion])).toEqual([
      ['co1', true, 0],
      ['co2', false, 0],
      ['co3', false, 0],
    ]);
  });

  it('brings back a deleted place with its items and notes, and merges the new stores by updatedAt', async () => {
    const hero = character('h1', 'c1', 1);
    await seedAll({
      campaigns: [campaign('c1', 1)],
      characters: [hero],
      partyMembers: [{ ...partyMember('m1', 9), player: 'Device' }],
      notes: [note('n1', { kind: 'campaign' }, 1)],
    });
    const chest = item('chest', { kind: 'place', id: 'p1' }, 2, { isContainer: true });
    const cup = item('cup', { kind: 'container', id: 'chest' }, 2);

    const counts = await importBackup(
      fullBackupOf({
        campaigns: [campaign('c1', 1)],
        characters: [hero],
        places: [place('p1', 'c1', 2)],
        items: [chest, cup],
        partyMembers: [{ ...partyMember('m1', 5), player: 'Backup' }],
        notes: [{ ...note('n1', { kind: 'campaign' }, 4), text: 'Newer' }, note('n2', { kind: 'place', id: 'p1' }, 2)],
      }),
    );

    expect(counts).toEqual({ added: 4, updated: 1 });
    expect(await db.places.toArray()).toEqual([place('p1', 'c1', 2)]);
    expect(await db.items.orderBy('id').toArray()).toEqual([chest, cup]);
    expect((await db.partyMembers.get('m1'))?.player).toBe('Device');
    expect(await db.notes.orderBy('id').toArray()).toEqual([
      { ...note('n1', { kind: 'campaign' }, 4), text: 'Newer' },
      note('n2', { kind: 'place', id: 'p1' }, 2),
    ]);
  });

  it('repairs holders that only the merge made invalid', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(50_000);
    const atPlace: Holder = { kind: 'place', id: 'p1' };
    const box = item('box', atPlace, 1, { isContainer: true });
    const rope = item('rope', { kind: 'container', id: 'box' }, 1);
    await seedAll({ campaigns: [campaign('c1', 1)], places: [place('p1', 'c1', 1)], items: [box, rope] });

    const counts = await importBackup(
      fullBackupOf({
        campaigns: [campaign('c1', 1)],
        places: [place('p1', 'c1', 1)],
        items: [{ ...box, isContainer: false, updatedAt: 5 }],
      }),
    );

    expect(counts).toEqual({ added: 0, updated: 1 });
    expect(await db.items.orderBy('id').toArray()).toEqual([
      { ...box, isContainer: false, updatedAt: 5 },
      { ...rope, holder: atPlace, updatedAt: 50_000 },
    ]);
  });

  it('ends attunement on an item the merge took off its character', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(50_000);
    const bag = item('bag', { kind: 'character', id: 'h1' }, 1, { isContainer: true });
    const ring = item('ring', { kind: 'container', id: 'bag' }, 5, { needsAttunement: true, attuned: true });
    await seedAll({
      campaigns: [campaign('c1', 1)],
      characters: [character('h1', 'c1', 1)],
      places: [place('p1', 'c1', 1)],
      items: [bag, ring],
    });

    const counts = await importBackup(
      fullBackupOf({
        campaigns: [campaign('c1', 1)],
        places: [place('p1', 'c1', 1)],
        items: [
          { ...bag, holder: { kind: 'place', id: 'p1' }, updatedAt: 3 },
          { ...ring, attuned: false, updatedAt: 2 },
        ],
      }),
    );

    expect(counts).toEqual({ added: 0, updated: 1 });
    expect(await db.items.orderBy('id').toArray()).toEqual([
      { ...bag, holder: { kind: 'place', id: 'p1' }, updatedAt: 3 },
      { ...ring, attuned: false, updatedAt: 50_000 },
    ]);
  });
});
