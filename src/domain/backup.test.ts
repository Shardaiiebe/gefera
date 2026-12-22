import { describe, expect, it } from 'vitest';
import { CONDITIONS } from '@/rules/conditions';
import { SKILL_IDS } from '@/rules/skills';
import { backupFileName, parseBackup, serializeBackup, type BackupData } from './backup';
import { withPhbPack, type Campaign } from './campaign';
import { newAlly, type Ally } from './ally';
import { newCompanion, type Companion } from './companion';
import { emptyBuildFields, newCharacter, type Character } from './character';
import { noCoins } from './coins';
import { newDraft, type Draft } from './draft';
import type { Holder, Item } from './inventory';
import { parseName } from './name';
import type { Note, NoteAbout } from './note';
import { newPartyMember, type PartyMember } from './party';
import { newPlace, type Place } from './place';
import { emptyPlayFields } from './play';
import { upgradePackV1, upgradePackV2 } from './packUpgrade';
import { homebrewItem, testCreature, testHomebrewPack, testPack, testPackV1 } from './testPacks';

function name(input: string) {
  const result = parseName(input);
  if (!result.ok) {
    throw new Error(input);
  }
  return result.name;
}

const campaign: Campaign = {
  id: 'c1',
  name: 'Campaign',
  packIds: ['srd-5.1', 'test-pack', 'removed-pack'],
  optionalRules: ['test-pack:rule:flanking'],
  levelling: 'milestone',
  rollEachDart: false,
  createdAt: 1,
  updatedAt: 2,
};
const otherCampaign: Campaign = {
  id: 'c2',
  name: 'Other campaign',
  packIds: [],
  optionalRules: [],
  levelling: 'milestone',
  rollEachDart: false,
  createdAt: 1,
  updatedAt: 2,
};
const character: Character = {
  ...newCharacter({ id: 'h1', campaignId: 'c1', name: name('Veylan'), now: 3 }),
  archived: true,
  proficiencies: {
    tools: [{ name: "Thieves' tools", proficiency: 'expertise', ability: 'dex' }],
    languages: ['Common', 'Elvish'],
    armor: ['Light armor'],
    weapons: ['Rapiers'],
  },
  attunementLimit: 4,
  coins: { ...noCoins(), gp: 12, pp: 1 },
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
      libraryRef: { packId: 'srd-5.1', entryId: 'srd-5.1:spell:bless' },
      source: null,
      countsFor: null,
    },
    { id: 's2', name: 'Guidance', level: 0, prepared: false, alwaysPrepared: true, concentration: true, ritual: false, notes: '', libraryRef: null, source: null, countsFor: null },
    { id: 's3', name: 'Detect magic', level: 1, prepared: false, alwaysPrepared: false, concentration: true, ritual: true, notes: '', libraryRef: null, source: null, countsFor: null },
  ],
  spellSlots: emptyPlayFields().spellSlots.map((slot, index) => (index < 2 ? { max: 3, used: index } : slot)),
  pactSlots: { count: 2, level: 3, used: 1 },
  resources: [
    { id: 'r1', name: 'Channel Divinity', max: 1, used: 1, pool: false, source: null, recovery: { on: 'shortRest', amount: { kind: 'all' } } },
    {
      id: 'r2',
      name: 'Sorcery points',
      max: 20,
      used: 5,
      pool: true,
      source: null,
      recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: 4 },
    },
    {
      id: 'r3',
      name: 'Wand of magic missiles',
      max: 7,
      used: 2,
      pool: true,
      source: null,
      recovery: { on: 'dawn', amount: { kind: 'entered' } },
    },
    {
      id: 'r4',
      name: 'Cube of force',
      max: 36,
      used: 0,
      pool: true,
      source: null,
      recovery: { on: 'dawn', amount: { kind: 'fixed', amount: 2 } },
    },
    { id: 'r5', name: 'Ring of three wishes', max: 3, used: 1, pool: false, source: null, recovery: { on: 'manual' } },
    {
      id: 'r6',
      name: 'Rage',
      max: 3,
      used: 0,
      pool: false,
      source: null,
      recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null },
    },
  ],
  hitDice: { ...emptyPlayFields().hitDice, d8: { max: 3, used: 1 }, d10: { max: 2, used: 0 } },
  conditions: ['poisoned', 'prone'],
  exhaustion: 2,
  concentration: 'Bless',
};
const stranger = newCharacter({ id: 'h2', campaignId: 'c2', name: name('Stranger'), now: 3 });
const place: Place = {
  ...newPlace({ id: 'p1', campaignId: 'c1', name: name('The Yawning Portal'), now: 5 }),
  coins: { ...noCoins(), sp: 30 },
};
const farPlace = newPlace({ id: 'p2', campaignId: 'c2', name: name('Far away'), now: 5 });

function item(id: string, holder: Holder, patch: Partial<Item> = {}): Item {
  return {
    id,
    campaignId: 'c1',
    holder,
    name: id,
    quantity: 1,
    weightHundredths: 0,
    value: { amount: 0, coin: 'gp' },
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
    createdAt: 6,
    updatedAt: 7,
    ...patch,
  };
}

const items: Item[] = [
  item('box', { kind: 'character', id: 'h1' }, { isContainer: true, contentsWeightless: true, weightHundredths: 500 }),
  item('rope', { kind: 'container', id: 'box' }, { weightHundredths: 1_000, notes: '50 feet' }),
  item('ring', { kind: 'character', id: 'h1' }, { needsAttunement: true, attuned: true, value: { amount: 500, coin: 'gp' } }),
  item('wand', { kind: 'character', id: 'h1' }, { libraryRef: { packId: 'test-pack', entryId: 'test-pack:magic-item:wand-of-fireballs' } }),
  item('arrows', { kind: 'place', id: 'p1' }, { quantity: 20, weightHundredths: 5, value: { amount: 1, coin: 'cp' } }),
];
const partyMembers: PartyMember[] = [
  newPartyMember({ id: 'm1', campaignId: 'c1', name: name('Brom'), now: 8 }),
  {
    ...newPartyMember({ id: 'm2', campaignId: 'c1', name: name('Ilse'), now: 8 }),
    className: 'Fighter',
    player: 'Sam',
    hitPoints: { current: 0, max: 44 },
    armorClass: 18,
    conditions: ['unconscious'],
  },
];
const allies: Ally[] = [
  newAlly({
    id: 'a1',
    campaignId: 'c1',
    fields: {
      name: name('Wolf'),
      maxHitPoints: 11,
      armorClass: 13,
      speed: '40 ft.',
      initiativeBonus: 2,
      attacks: [
        { name: 'Bite', toHit: 4, damage: '2d4 + 2 piercing' },
        { name: 'Howl', toHit: null, damage: '' },
      ],
      about: 'Knocks prone on a hit.',
    },
    now: 8,
  }),
  {
    ...newAlly({
      id: 'a2',
      campaignId: 'c2',
      fields: { name: name('Guard'), maxHitPoints: 1, armorClass: 0, speed: '', initiativeBonus: -10, attacks: [], about: '' },
      now: 8,
    }),
    hitPoints: { current: 0, max: 1, temporary: 999 },
    conditions: ['stunned'],
    setAside: true,
  },
];

const wolf = testCreature('srd-5.1', 'wolf', {
  actions: [{ name: 'Howl', text: 'The wolf howls.', uses: { kind: 'perDay', count: 2 }, timing: 'bonusAction' }],
});
const familiar: Companion = {
  ...newCompanion({
    id: 'co1',
    owner: character,
    fields: {
      grant: 'srd-5.1:feature:pact-of-the-chain#familiar',
      role: 'familiar',
      state: null,
      nickname: name('Grey'),
      creature: wolf,
      libraryRef: { packId: 'srd-5.1', entryId: wolf.id },
      castLevel: 1,
      creatureType: 'fey',
      maxHitPoints: 11,
    },
    now: 8,
  }),
  hitPoints: { current: 4, max: 11, temporary: 2 },
  conditions: ['prone'],
  exhaustion: 1,
  actionUses: { Howl: 2 },
  formNames: [
    { form: 'srd-5.1:creature:owl', name: 'Hoothoot' },
    { form: 'srd-5.1:creature:crab', name: null },
  ],
  setAside: true,
  updatedAt: 9,
};
const steed = newCompanion({
  id: 'co2',
  owner: stranger,
  fields: {
    grant: 'item:i1#shadow',
    role: 'summon',
    state: 'test-extras:feature:tide-channel-divinity-riptide#riptide',
    nickname: null,
    creature: wolf,
    libraryRef: { packId: 'srd-5.1', entryId: wolf.id },
    castLevel: null,
    creatureType: null,
    maxHitPoints: 999,
  },
  now: 8,
});

function note(id: string, about: NoteAbout, title = ''): Note {
  return { id, campaignId: 'c1', title, text: `Text of ${id}`, about, createdAt: 9, updatedAt: 9 };
}

const notes: Note[] = [
  note('n1', { kind: 'campaign' }, 'The plot'),
  note('n2', { kind: 'session', date: '2026-12-01' }),
  note('n3', { kind: 'place', id: 'p1' }),
  note('n4', { kind: 'item', id: 'rope' }),
  note('n5', { kind: 'partyMember', id: 'm1' }),
  note('n6', { kind: 'character', id: 'h1' }),
];
const draft: Draft = {
  ...newDraft({ id: 'd1', campaignId: 'c1', now: 4 }),
  classes: [
    { name: 'Wizard', level: null },
    { name: '', level: 2 },
  ],
  abilityScores: { str: null, dex: 14, con: null, int: 18, wis: null, cha: null },
};

const data: BackupData = {
  campaigns: [campaign, otherCampaign],
  characters: [character, stranger],
  drafts: [draft],
  items,
  places: [place, farPlace],
  partyMembers,
  notes,
  allies,
  companions: [],
  packs: [testPack(), testPack('second-pack', 3)],
  homebrewPacks: [testHomebrewPack(), testHomebrewPack('homebrew-ours', 'Our Brew', 4)],
  homebrew: [homebrewItem('lantern', 5), homebrewItem('compass', 6), homebrewItem('lantern', 7, {}, 'homebrew-ours')],
};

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

type Json = Record<string, unknown>;

function validFile(): Json {
  return JSON.parse(serializeBackup(data, 10)) as Json;
}

// A version 7 file: the same records without companions, its characters without a form pool or recent forms.
function v7File(): Json {
  const file = validFile();
  return {
    ...without(file, 'companions'),
    version: 7,
    characters: (file.characters as Json[]).map((character) => without(without(character, 'formHitPoints'), 'recentForms')),
  };
}

function characterOf(file: Json): Json {
  return (file.characters as Json[])[0] as Json;
}

function withCharacter(file: Json, change: Json): Json {
  return { ...file, characters: [{ ...characterOf(file), ...change }, ...(file.characters as Json[]).slice(1)] };
}

function withRecord(file: Json, key: keyof BackupData, id: string, change: Json): Json {
  return { ...file, [key]: (file[key] as Json[]).map((record) => (record.id === id ? { ...record, ...change } : record)) };
}

function without(record: Json, key: string): Json {
  return Object.fromEntries(Object.entries(record).filter(([name]) => name !== key));
}

function duplicated(file: Json, key: keyof BackupData): Json {
  const records = file[key] as Json[];
  return { ...file, [key]: [...records, records[0]] };
}

function withDraft(file: Json, change: Json): Json {
  return { ...file, drafts: [{ ...((file.drafts as Json[])[0] as Json), ...change }] };
}

function withProficiencies(file: Json, change: Json): Json {
  return withCharacter(file, { proficiencies: { ...(characterOf(file).proficiencies as Json), ...change } });
}

function parse(file: Json) {
  return parseBackup(JSON.stringify(file));
}

const noScores = { str: null, dex: null, con: null, int: null, wis: null, cha: null };
const fullArray = { str: 8, dex: 15, con: 13, int: 10, wis: 14, cha: 12 };
const fullPointBuy = { str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: 8 };
const allFifteen = { str: 15, dex: 15, con: 15, int: 15, wis: 15, cha: 15 };

// A version 1 file with every field the app wrote before drafts, archiving and proficiencies. Never change it.
const V1_FILE = `{
  "format": "gefera-backup",
  "version": 1,
  "exportedAt": 1764800000000,
  "campaigns": [
    { "id": "c1", "name": "The Salt Road", "createdAt": 1764700000000, "updatedAt": 1764750000000 }
  ],
  "characters": [
    {
      "id": "h1",
      "campaignId": "c1",
      "name": "Veylan",
      "race": "Half-elf",
      "classes": [{ "name": "Cleric", "level": 3 }, { "name": "Rogue", "level": 2 }],
      "abilityScores": { "str": 8, "dex": 14, "con": 12, "int": 10, "wis": 18, "cha": 13 },
      "saveProficiencies": { "str": false, "dex": false, "con": false, "int": false, "wis": true, "cha": true },
      "skills": {
        "acrobatics": "none", "animal-handling": "none", "arcana": "none", "athletics": "none",
        "deception": "none", "history": "none", "insight": "proficient", "intimidation": "none",
        "investigation": "none", "medicine": "proficient", "nature": "none", "perception": "none",
        "performance": "none", "persuasion": "none", "religion": "proficient", "sleight-of-hand": "none",
        "stealth": "expertise", "survival": "none"
      },
      "hitPoints": { "current": 22, "max": 31, "temporary": 0 },
      "armorClass": 16,
      "speed": 30,
      "createdAt": 1764710000000,
      "updatedAt": 1764760000000
    }
  ]
}`;

// A version 2 file with every field the app wrote before inventory, places, party and notes. Never change it.
const V2_FILE = `{
  "format": "gefera-backup",
  "version": 2,
  "exportedAt": 1764900000000,
  "campaigns": [
    { "id": "c1", "name": "The Salt Road", "createdAt": 1764700000000, "updatedAt": 1764750000000 }
  ],
  "characters": [
    {
      "id": "h1",
      "campaignId": "c1",
      "name": "Veylan",
      "race": "Half-elf",
      "classes": [{ "name": "Cleric", "level": 3 }, { "name": "Rogue", "level": 2 }],
      "abilityScores": { "str": 8, "dex": 14, "con": 12, "int": 10, "wis": 18, "cha": 13 },
      "saveProficiencies": { "str": false, "dex": false, "con": false, "int": false, "wis": true, "cha": true },
      "skills": {
        "acrobatics": "none", "animal-handling": "none", "arcana": "none", "athletics": "none",
        "deception": "none", "history": "none", "insight": "proficient", "intimidation": "none",
        "investigation": "none", "medicine": "proficient", "nature": "none", "perception": "none",
        "performance": "none", "persuasion": "none", "religion": "proficient", "sleight-of-hand": "none",
        "stealth": "expertise", "survival": "none"
      },
      "hitPoints": { "current": 22, "max": 31, "temporary": 0 },
      "armorClass": 16,
      "speed": 30,
      "archived": true,
      "proficiencies": {
        "tools": [{ "name": "Thieves' tools", "proficiency": "expertise" }],
        "languages": ["Common", "Elvish"],
        "armor": ["Light armor"],
        "weapons": []
      },
      "createdAt": 1764710000000,
      "updatedAt": 1764760000000
    }
  ],
  "drafts": [
    {
      "id": "d1",
      "campaignId": "c1",
      "name": "",
      "race": "Elf",
      "classes": [{ "name": "Wizard", "level": null }],
      "abilityScores": { "str": null, "dex": 14, "con": null, "int": 18, "wis": null, "cha": null },
      "saveProficiencies": { "str": false, "dex": false, "con": false, "int": true, "wis": false, "cha": false },
      "skills": {
        "acrobatics": "none", "animal-handling": "none", "arcana": "proficient", "athletics": "none",
        "deception": "none", "history": "none", "insight": "none", "intimidation": "none",
        "investigation": "none", "medicine": "none", "nature": "none", "perception": "none",
        "performance": "none", "persuasion": "none", "religion": "none", "sleight-of-hand": "none",
        "stealth": "none", "survival": "none"
      },
      "hitPoints": { "max": null },
      "armorClass": null,
      "speed": 30,
      "proficiencies": { "tools": [], "languages": ["Common"], "armor": [], "weapons": [] },
      "createdAt": 1764720000000,
      "updatedAt": 1764770000000
    }
  ]
}`;

// A version 3 file with every field the app wrote before spells, resources, conditions and allies. Never change it.
const V3_FILE = `{
  "format": "gefera-backup",
  "version": 3,
  "exportedAt": 1764950000000,
  "campaigns": [
    { "id": "c1", "name": "The Salt Road", "createdAt": 1764700000000, "updatedAt": 1764750000000 }
  ],
  "characters": [
    {
      "id": "h1",
      "campaignId": "c1",
      "name": "Veylan",
      "race": "Half-elf",
      "classes": [{ "name": "Cleric", "level": 3 }, { "name": "Rogue", "level": 2 }],
      "abilityScores": { "str": 8, "dex": 14, "con": 12, "int": 10, "wis": 18, "cha": 13 },
      "saveProficiencies": { "str": false, "dex": false, "con": false, "int": false, "wis": true, "cha": true },
      "skills": {
        "acrobatics": "none", "animal-handling": "none", "arcana": "none", "athletics": "none",
        "deception": "none", "history": "none", "insight": "proficient", "intimidation": "none",
        "investigation": "none", "medicine": "proficient", "nature": "none", "perception": "none",
        "performance": "none", "persuasion": "none", "religion": "proficient", "sleight-of-hand": "none",
        "stealth": "expertise", "survival": "none"
      },
      "hitPoints": { "current": 22, "max": 31, "temporary": 3 },
      "armorClass": 16,
      "speed": 30,
      "archived": false,
      "proficiencies": {
        "tools": [{ "name": "Thieves' tools", "proficiency": "expertise", "ability": "dex" }],
        "languages": ["Common", "Elvish"],
        "armor": ["Light armor"],
        "weapons": []
      },
      "attunementLimit": 3,
      "coins": { "cp": 4, "sp": 0, "ep": 0, "gp": 120, "pp": 1 },
      "createdAt": 1764710000000,
      "updatedAt": 1764760000000
    }
  ],
  "drafts": [
    {
      "id": "d1",
      "campaignId": "c1",
      "name": "",
      "race": "Elf",
      "classes": [{ "name": "Wizard", "level": null }],
      "abilityMethod": "manual",
      "pointBuyBudget": 27,
      "abilityScores": { "str": null, "dex": 14, "con": null, "int": 18, "wis": null, "cha": null },
      "saveProficiencies": { "str": false, "dex": false, "con": false, "int": true, "wis": false, "cha": false },
      "skills": {
        "acrobatics": "none", "animal-handling": "none", "arcana": "proficient", "athletics": "none",
        "deception": "none", "history": "none", "insight": "none", "intimidation": "none",
        "investigation": "none", "medicine": "none", "nature": "none", "perception": "none",
        "performance": "none", "persuasion": "none", "religion": "none", "sleight-of-hand": "none",
        "stealth": "none", "survival": "none"
      },
      "hitPoints": { "max": null },
      "armorClass": null,
      "speed": 30,
      "proficiencies": { "tools": [], "languages": ["Common"], "armor": [], "weapons": [] },
      "createdAt": 1764720000000,
      "updatedAt": 1764770000000
    }
  ],
  "items": [
    {
      "id": "i1", "campaignId": "c1", "holder": { "kind": "character", "id": "h1" }, "name": "Backpack",
      "quantity": 1, "weightHundredths": 500, "value": { "amount": 2, "coin": "gp" }, "notes": "",
      "needsAttunement": false, "attuned": false, "isContainer": true, "contentsWeightless": false,
      "createdAt": 1764730000000, "updatedAt": 1764730000000
    },
    {
      "id": "i2", "campaignId": "c1", "holder": { "kind": "container", "id": "i1" }, "name": "Rope",
      "quantity": 1, "weightHundredths": 1000, "value": { "amount": 1, "coin": "gp" }, "notes": "50 feet",
      "needsAttunement": false, "attuned": false, "isContainer": false, "contentsWeightless": false,
      "createdAt": 1764730000000, "updatedAt": 1764730000000
    }
  ],
  "places": [
    {
      "id": "p1", "campaignId": "c1", "name": "The Gilded Goose", "coins": { "cp": 0, "sp": 30, "ep": 0, "gp": 0, "pp": 0 },
      "createdAt": 1764740000000, "updatedAt": 1764740000000
    }
  ],
  "partyMembers": [
    {
      "id": "m1", "campaignId": "c1", "name": "Brom", "className": "Fighter", "player": "Sam",
      "hitPoints": { "current": 30, "max": 44 }, "armorClass": 18,
      "createdAt": 1764745000000, "updatedAt": 1764745000000
    }
  ],
  "notes": [
    {
      "id": "n1", "campaignId": "c1", "title": "", "text": "Owes us a favour.", "about": { "kind": "partyMember", "id": "m1" },
      "createdAt": 1764746000000, "updatedAt": 1764746000000
    }
  ]
}`;

const PACK_DEFAULTS = { packIds: ['srd-5.1'], optionalRules: [], levelling: 'milestone', rollEachDart: false };

// Version 9 switches the PHB on in every campaign of an older file, since it was built in before.
const UPGRADED_PACK_DEFAULTS = { ...PACK_DEFAULTS, packIds: ['srd-5.1', 'phb-2014'] };

const phbOn = (entry: Json): Json => ({ ...entry, packIds: [...(entry.packIds as string[]), 'phb-2014'] });

// A version 4 file with every field the app wrote before packs and library links. Never change it.
const V4_FILE = `{
  "format": "gefera-backup",
  "version": 4,
  "exportedAt": 1765000000000,
  "campaigns": [
    { "id": "c1", "name": "The Salt Road", "createdAt": 1764700000000, "updatedAt": 1764750000000 }
  ],
  "characters": [
    {
      "id": "h1",
      "campaignId": "c1",
      "name": "Veylan",
      "race": "Half-elf",
      "classes": [{ "name": "Cleric", "level": 3 }, { "name": "Rogue", "level": 2 }],
      "abilityScores": { "str": 8, "dex": 14, "con": 12, "int": 10, "wis": 18, "cha": 13 },
      "saveProficiencies": { "str": false, "dex": false, "con": false, "int": false, "wis": true, "cha": true },
      "skills": {
        "acrobatics": "none", "animal-handling": "none", "arcana": "none", "athletics": "none",
        "deception": "none", "history": "none", "insight": "proficient", "intimidation": "none",
        "investigation": "none", "medicine": "proficient", "nature": "none", "perception": "none",
        "performance": "none", "persuasion": "none", "religion": "proficient", "sleight-of-hand": "none",
        "stealth": "expertise", "survival": "none"
      },
      "hitPoints": { "current": 22, "max": 31, "temporary": 3 },
      "armorClass": 16,
      "speed": 30,
      "archived": false,
      "proficiencies": {
        "tools": [{ "name": "Thieves' tools", "proficiency": "expertise", "ability": "dex" }],
        "languages": ["Common", "Elvish"],
        "armor": ["Light armor"],
        "weapons": []
      },
      "attunementLimit": 3,
      "coins": { "cp": 4, "sp": 0, "ep": 0, "gp": 120, "pp": 1 },
      "spells": [
        {
          "id": "s1", "name": "Bless", "level": 1, "prepared": true, "alwaysPrepared": false,
          "concentration": true, "ritual": false, "notes": "Up to 3 creatures"
        }
      ],
      "spellSlots": [
        { "max": 4, "used": 1 }, { "max": 2, "used": 0 }, { "max": 0, "used": 0 }, { "max": 0, "used": 0 },
        { "max": 0, "used": 0 }, { "max": 0, "used": 0 }, { "max": 0, "used": 0 }, { "max": 0, "used": 0 },
        { "max": 0, "used": 0 }
      ],
      "pactSlots": { "count": 0, "level": 1, "used": 0 },
      "resources": [
        {
          "id": "r1", "name": "Channel Divinity", "max": 1, "used": 0, "pool": false,
          "recovery": { "on": "shortRest", "amount": { "kind": "all" } }
        }
      ],
      "hitDice": {
        "d6": { "max": 0, "used": 0 }, "d8": { "max": 5, "used": 1 },
        "d10": { "max": 0, "used": 0 }, "d12": { "max": 0, "used": 0 }
      },
      "deathSaves": { "successes": 0, "failures": 0 },
      "conditions": ["poisoned"],
      "exhaustion": 1,
      "concentration": "Bless",
      "createdAt": 1764710000000,
      "updatedAt": 1764760000000
    }
  ],
  "drafts": [],
  "items": [
    {
      "id": "i1", "campaignId": "c1", "holder": { "kind": "character", "id": "h1" }, "name": "Backpack",
      "quantity": 1, "weightHundredths": 500, "value": { "amount": 2, "coin": "gp" }, "notes": "",
      "needsAttunement": false, "attuned": false, "isContainer": true, "contentsWeightless": false,
      "createdAt": 1764730000000, "updatedAt": 1764730000000
    },
    {
      "id": "i2", "campaignId": "c1", "holder": { "kind": "container", "id": "i1" }, "name": "Arrows",
      "quantity": 20, "weightHundredths": 5, "value": { "amount": 5, "coin": "cp" }, "notes": "",
      "needsAttunement": false, "attuned": false, "isContainer": false, "contentsWeightless": false,
      "createdAt": 1764730000000, "updatedAt": 1764730000000
    }
  ],
  "places": [],
  "partyMembers": [
    {
      "id": "m1", "campaignId": "c1", "name": "Brom", "className": "Fighter", "player": "Sam",
      "hitPoints": { "current": 30, "max": 44 }, "armorClass": 18, "conditions": [],
      "createdAt": 1764745000000, "updatedAt": 1764745000000
    }
  ],
  "notes": [],
  "allies": [
    {
      "id": "a1", "campaignId": "c1", "name": "Wolf",
      "hitPoints": { "current": 11, "max": 11, "temporary": 0 }, "armorClass": 13, "speed": "40 ft.",
      "initiativeBonus": 2, "attacks": [{ "name": "Bite", "toHit": 4, "damage": "2d4 + 2 piercing" }],
      "about": "", "conditions": [], "setAside": false,
      "createdAt": 1764747000000, "updatedAt": 1764747000000
    }
  ]
}`;

// A version 5 file with homebrew in the one homebrew pack and a link to it. Never change it.
const V5_FILE = `{
  "format": "gefera-backup",
  "version": 5,
  "exportedAt": 1765000000000,
  "campaigns": [
    {
      "id": "c1", "name": "The Salt Road", "packIds": ["srd-5.1", "test-pack"],
      "optionalRules": ["test-pack:rule:flanking"], "createdAt": 1764700000000, "updatedAt": 1764750000000
    },
    {
      "id": "c2", "name": "The Tin Crown", "packIds": [], "optionalRules": [],
      "createdAt": 1764710000000, "updatedAt": 1764710000000
    }
  ],
  "characters": [],
  "drafts": [],
  "items": [
    {
      "id": "i1", "campaignId": "c1", "holder": { "kind": "place", "id": "p1" }, "name": "Ember Staff",
      "quantity": 1, "weightHundredths": 400, "value": { "amount": 0, "coin": "gp" }, "notes": "",
      "needsAttunement": true, "attuned": false, "isContainer": false, "contentsWeightless": false,
      "libraryRef": { "packId": "homebrew", "entryId": "homebrew:magic-item:0b6c1a3e-2f4d-4c8e-9a1b-7d5e3f2a1c0b" },
      "createdAt": 1764900000000, "updatedAt": 1764900000000
    }
  ],
  "places": [
    {
      "id": "p1", "campaignId": "c1", "name": "Inn", "coins": { "cp": 0, "sp": 0, "ep": 0, "gp": 3, "pp": 0 },
      "createdAt": 1764890000000, "updatedAt": 1764890000000
    }
  ],
  "partyMembers": [],
  "notes": [],
  "allies": [],
  "packs": [],
  "homebrew": [
    {
      "id": "homebrew:magic-item:0b6c1a3e-2f4d-4c8e-9a1b-7d5e3f2a1c0b", "packId": "homebrew", "type": "magic-item",
      "entry": {
        "id": "homebrew:magic-item:0b6c1a3e-2f4d-4c8e-9a1b-7d5e3f2a1c0b", "name": "Ember Staff", "edition": "2014",
        "source": { "book": "Homebrew", "page": null }, "facts": [],
        "text": [{ "kind": "paragraph", "lead": null, "text": "Warm to the touch." }],
        "kind": "staff", "rarity": "rare", "attunement": { "required": true, "by": null },
        "charges": { "max": 3, "recovery": { "on": "dawn", "amount": { "kind": "entered" } } },
        "weightHundredths": 400, "isContainer": false, "contentsWeightless": false, "variantOf": null
      },
      "createdAt": 1764800000000, "updatedAt": 1764850000000
    }
  ]
}`;

function v5File(): Json {
  return JSON.parse(V5_FILE) as Json;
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

function v3File(): Json {
  return JSON.parse(V3_FILE) as Json;
}

const NO_BUILD = emptyBuildFields();

const withSource = (row: Json) => ({ ...row, source: null });

// What versions 7 and 8 add to the records of an older file (`states`, `statePicks` and `extraSlots` since version 7, a
// spell's `countsFor`, with a default in version 7 itself, and `formHitPoints` and `recentForms` since version 8).
function characterV7(entry: Json): Json {
  return {
    ...entry,
    ...NO_BUILD,
    spells: ((entry.spells as Json[] | undefined) ?? []).map((row) => ({ ...withSource(row), countsFor: null })),
    resources: ((entry.resources as Json[] | undefined) ?? []).map(withSource),
    states: [],
    statePicks: {},
    extraSlots: NO_PLAY.extraSlots,
    formHitPoints: null,
    recentForms: [],
  };
}

const draftV7 = (entry: Json) => ({ ...entry, build: null });
const itemV7 = (entry: Json) => ({ ...entry, equipped: false, gear: null, chargesUsed: 0, usesKept: {}, madeFor: [] });
const campaignV7 = (entry: Json) => ({ ...entry, levelling: 'milestone', rollEachDart: false });

// A version 7 record as version 6 wrote it.
function withoutKeys(record: Json, keys: readonly string[]): Json {
  return Object.fromEntries(Object.entries(record).filter(([key]) => !keys.includes(key)));
}
const withoutSource = (row: Json) => withoutKeys(row, ['source']);
function characterV6(entry: Json): Json {
  return {
    ...withoutKeys(entry, [...Object.keys(NO_BUILD), 'states', 'statePicks', 'extraSlots', 'formHitPoints', 'recentForms']),
    spells: (entry.spells as Json[]).map((row) => withoutKeys(row, ['source', 'countsFor'])),
    resources: (entry.resources as Json[]).map(withoutSource),
  };
}

describe('parseBackup', () => {
  it('accepts a valid file with every record type', () => {
    expect(parseBackup(serializeBackup(data, 10))).toEqual({
      ok: true,
      backup: { format: 'gefera-backup', version: 9, exportedAt: 10, ...data },
    });
  });

  it('keeps homebrew creatures and packs with creatures', () => {
    const shadow = testCreature('homebrew', 'shadow');
    const homebrew = [...data.homebrew, { id: shadow.id, packId: 'homebrew', type: 'creature' as const, entry: shadow, createdAt: 1, updatedAt: 2 }];
    expect(parseBackup(serializeBackup({ ...data, homebrew }, 10))).toEqual({
      ok: true,
      backup: { format: 'gefera-backup', version: 9, exportedAt: 10, ...data, homebrew },
    });
    expect(data.packs.every((pack) => pack.entries.creatures.length === 1)).toBe(true);
  });

  it('reads a version 7 file written before states as being in none, and keeps the states a file has', () => {
    const file = v7File();
    const [first, ...rest] = file.characters as Json[];
    const { states, ...before } = first ?? {};
    const parsed = parse({ ...file, characters: [before, ...rest] });
    expect(states).toEqual([]);
    expect(parsed.ok && parsed.backup.characters[0]?.states).toEqual([]);

    const raging = parse({ ...file, characters: [{ ...before, states: ['x:feature:rage#raging'] }, ...rest] });
    expect(raging.ok && raging.backup.characters[0]?.states).toEqual(['x:feature:rage#raging']);
    expect(parse({ ...file, characters: [{ ...before, states: ['a#b', 'a#b'] }, ...rest] }).ok).toBe(false);
  });

  it('keeps list spells, the set ids naming them and the class a spell counts for', () => {
    const [first, ...rest] = data.characters;
    if (first === undefined) {
      throw new Error('The test data has no character.');
    }
    const [bless, ...spells] = first.spells;
    if (bless === undefined) {
      throw new Error('The test character has no spell.');
    }
    const listed: Character = {
      ...first,
      spells: [{ ...bless, id: 'list:bless', countsFor: 'srd-5.1:class:cleric' }, ...spells],
      spellSets: [{ id: 'day', name: 'Day', spellIds: ['list:bless', 'list:sunbeam'] }],
    };
    const withList = { ...data, characters: [listed, ...rest] };
    expect(parseBackup(serializeBackup(withList, 10))).toEqual({
      ok: true,
      backup: { format: 'gefera-backup', version: 9, exportedAt: 10, ...withList },
    });
  });

  it('reads a version 7 spell written before a spell could count for a class as left to the rules', () => {
    const file = v7File();
    const [first, ...rest] = file.characters as Json[];
    const character = first ?? {};
    const spells = (character.spells as Json[]).map((row) => withoutKeys(row, ['countsFor']));
    const parsed = parse({ ...file, characters: [{ ...character, spells }, ...rest] });
    expect(parsed.ok && parsed.backup.characters[0]?.spells.map((spell) => spell.countsFor)).toEqual([null, null, null]);
    const counted = [{ ...spells[0], countsFor: 'srd-5.1:class:cleric' }, ...spells.slice(1)];
    const kept = parse({ ...file, characters: [{ ...character, spells: counted }, ...rest] });
    expect(kept.ok && kept.backup.characters[0]?.spells[0]?.countsFor).toBe('srd-5.1:class:cleric');
    expect(parse({ ...file, characters: [{ ...character, spells: [{ ...spells[0], countsFor: '' }] }, ...rest] }).ok).toBe(false);
  });

  it('reads a version 7 file written before state picks as having none, and keeps the picks a file has', () => {
    const file = v7File();
    const [first, ...rest] = file.characters as Json[];
    const { statePicks, ...before } = first ?? {};
    const parsed = parse({ ...file, characters: [before, ...rest] });
    expect(statePicks).toEqual({});
    expect(parsed.ok && parsed.backup.characters[0]?.statePicks).toEqual({});

    const guised = { ...before, states: ['x:feature:guise#guise'], statePicks: { 'x:feature:guise#guise': 'guise-spring' } };
    const picked = parse({ ...file, characters: [guised, ...rest] });
    expect(picked.ok && picked.backup.characters[0]?.statePicks).toEqual({ 'x:feature:guise#guise': 'guise-spring' });
    expect(parse({ ...file, characters: [{ ...guised, statePicks: { 'x#a': 'Not a slug' } }, ...rest] }).ok).toBe(false);
  });

  it('reads a version 7 file written before extra slots as having none, and keeps the extra slots a file has', () => {
    const file = v7File();
    const [first, ...rest] = file.characters as Json[];
    const { extraSlots, ...before } = first ?? {};
    const parsed = parse({ ...file, characters: [before, ...rest] });
    expect(extraSlots).toEqual(NO_PLAY.extraSlots);
    expect(parsed.ok && parsed.backup.characters[0]?.extraSlots).toEqual(NO_PLAY.extraSlots);

    const font = { ...before, extraSlots: [0, 0, 1, 0, 0, 0, 0, 0, 0] };
    const kept = parse({ ...file, characters: [font, ...rest] });
    expect(kept.ok && kept.backup.characters[0]?.extraSlots).toEqual([0, 0, 1, 0, 0, 0, 0, 0, 0]);
    expect(parse({ ...file, characters: [{ ...font, extraSlots: [0, 0, 10, 0, 0, 0, 0, 0, 0] }, ...rest] }).ok).toBe(false);
    expect(parse({ ...file, characters: [{ ...font, extraSlots: [0, 0, -1, 0, 0, 0, 0, 0, 0] }, ...rest] }).ok).toBe(false);
    expect(parse({ ...file, characters: [{ ...font, extraSlots: [1] }, ...rest] }).ok).toBe(false);
  });

  it('reads a version 7 campaign written before Roll each dart as sharing one roll, and keeps the choice a file has', () => {
    const file = v7File();
    const [first, ...rest] = file.campaigns as Json[];
    const { rollEachDart, ...before } = first ?? {};
    expect(rollEachDart).toBe(false);
    const parsed = parse({ ...file, campaigns: [before, ...rest] });
    expect(parsed.ok && parsed.backup.campaigns[0]?.rollEachDart).toBe(false);
    const kept = parse({ ...file, campaigns: [{ ...before, rollEachDart: true }, ...rest] });
    expect(kept.ok && kept.backup.campaigns[0]?.rollEachDart).toBe(true);
    expect(parse({ ...file, campaigns: [{ ...before, rollEachDart: 'yes' }, ...rest] }).ok).toBe(false);
  });

  it('reads a pack without references as having none', () => {
    const file = validFile();
    const [first, ...rest] = file.packs as Json[];
    const { references, ...entries } = (first?.entries ?? {}) as Json;
    const parsed = parse({ ...file, packs: [{ ...first, entries }, ...rest] });

    expect(references).toHaveLength(1);
    expect(parsed.ok && parsed.backup.packs[0]?.entries.references).toEqual([]);
  });

  it('accepts an empty backup', () => {
    expect(parseBackup(serializeBackup(EMPTY, 10)).ok).toBe(true);
  });

  it('accepts party members whose stats are not known', () => {
    const unknown = { hitPoints: { current: null, max: null }, armorClass: null };
    expect(parse(withRecord(validFile(), 'partyMembers', 'm2', unknown)).ok).toBe(true);
  });

  it('reads an item without kept uses as keeping none, and refuses a kept use over the limit', () => {
    const file = validFile();
    const item = (file.items as Json[])[0] as Json;
    const parsed = parse(withRecord(file, 'items', item.id as string, { usesKept: undefined }));

    expect(parsed.ok && parsed.backup.items[0]?.usesKept).toEqual({});
    expect(parse(withRecord(file, 'items', item.id as string, { usesKept: { daily: 1000 } })).ok).toBe(false);
  });

  it('reads an item without states it is made for as made for none, and keeps them only on body armour', () => {
    const file = validFile();
    const id = ((file.items as Json[])[0] as Json).id as string;
    const wings = 'srd-5.1:feature:dragon-wings#wings';
    const armour = (category: string) => ({
      gear: { weapon: null, armor: { category, base: 14, dexBonus: true, maxDex: 2, strength: null, stealthDisadvantage: false, bonus: 0 } },
    });
    const parsed = parse(withRecord(file, 'items', id, { madeFor: undefined }));

    expect(parsed.ok && parsed.backup.items[0]?.madeFor).toEqual([]);
    const marked = parse(withRecord(file, 'items', id, { ...armour('medium'), madeFor: [wings] }));
    expect(marked.ok && marked.backup.items[0]?.madeFor).toEqual([wings]);
    expect(parse(withRecord(file, 'items', id, { ...armour('shield'), madeFor: [wings] })).ok).toBe(false);
    expect(parse(withRecord(file, 'items', id, { gear: null, madeFor: [wings] })).ok).toBe(false);
    expect(parse(withRecord(file, 'items', id, { ...armour('medium'), madeFor: [wings, wings] })).ok).toBe(false);
  });

  it('accepts an item in a container at a place', () => {
    expect(parse(withRecord(validFile(), 'items', 'box', { holder: { kind: 'place', id: 'p1' } })).ok).toBe(true);
  });

  it('accepts total level 20 over two classes', () => {
    const classes = [
      { name: 'A', level: 10 },
      { name: 'B', level: 10 },
    ];
    expect(parse(withCharacter(validFile(), { classes })).ok).toBe(true);
  });

  it('accepts a draft without class rows and with a total level of 20', () => {
    expect(parse(withDraft(validFile(), { classes: [] })).ok).toBe(true);
    expect(
      parse(
        withDraft(validFile(), {
          classes: [
            { name: 'A', level: 19 },
            { name: 'B', level: 1 },
            { name: 'C', level: null },
          ],
        }),
      ).ok,
    ).toBe(true);
  });

  it('accepts a draft whose id is also a character id', () => {
    expect(parse(withDraft(validFile(), { id: 'h1' })).ok).toBe(true);
  });

  it('accepts 50 entries in a list', () => {
    const languages = Array.from({ length: 50 }, (_, index) => `Language ${String(index)}`);
    expect(parse(withProficiencies(validFile(), { languages })).ok).toBe(true);
  });

  it('converts a version 1 file', () => {
    const parsed = parseBackup(V1_FILE);
    if (!parsed.ok) {
      throw new Error('Version 1 file should parse.');
    }
    const v1 = JSON.parse(V1_FILE) as { characters: Json[] };

    expect(parsed.backup).toEqual({
      format: 'gefera-backup',
      version: 9,
      companions: [],
      exportedAt: 1764800000000,
      campaigns: [
        { id: 'c1', name: 'The Salt Road', createdAt: 1764700000000, updatedAt: 1764750000000, ...UPGRADED_PACK_DEFAULTS },
      ],
      characters: [
        {
          ...v1.characters[0],
          archived: false,
          proficiencies: { tools: [], languages: [], armor: [], weapons: [] },
          attunementLimit: 3,
          coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
          ...NO_PLAY,
          ...NO_BUILD,
        },
      ],
      drafts: [],
      items: [],
      places: [],
      partyMembers: [],
      notes: [],
      allies: [],
      packs: [],
      homebrewPacks: [],
      homebrew: [],
    });
    expect(Object.keys(parsed.backup.characters[0]?.skills ?? {})).toEqual([...SKILL_IDS]);
  });

  it('converts a version 2 file', () => {
    const parsed = parseBackup(V2_FILE);
    if (!parsed.ok) {
      throw new Error('Version 2 file should parse.');
    }
    const v2 = JSON.parse(V2_FILE) as { campaigns: Json[]; characters: Json[]; drafts: Json[] };

    expect(parsed.backup).toEqual({
      format: 'gefera-backup',
      version: 9,
      companions: [],
      exportedAt: 1764900000000,
      campaigns: v2.campaigns.map((entry) => ({ ...entry, ...UPGRADED_PACK_DEFAULTS })),
      characters: [
        {
          ...v2.characters[0],
          proficiencies: {
            tools: [{ name: "Thieves' tools", proficiency: 'expertise', ability: null }],
            languages: ['Common', 'Elvish'],
            armor: ['Light armor'],
            weapons: [],
          },
          attunementLimit: 3,
          coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
          ...NO_PLAY,
          ...NO_BUILD,
        },
      ],
      drafts: [
        {
          ...v2.drafts[0],
          abilityMethod: 'manual',
          pointBuyBudget: 27,
          build: null,
        },
      ],
      items: [],
      places: [],
      partyMembers: [],
      notes: [],
      allies: [],
      packs: [],
      homebrewPacks: [],
      homebrew: [],
    });
  });

  it('converts a version 3 file', () => {
    const parsed = parseBackup(V3_FILE);
    if (!parsed.ok) {
      throw new Error('Version 3 file should parse.');
    }
    const v3 = v3File() as Record<string, Json[]>;

    expect(parsed.backup).toEqual({
      ...v3,
      version: 9,
      companions: [],
      campaigns: v3.campaigns?.map((entry) => ({ ...entry, ...UPGRADED_PACK_DEFAULTS })),
      characters: v3.characters?.map((entry) => characterV7({ ...entry, ...NO_PLAY })),
      drafts: v3.drafts?.map(draftV7),
      items: v3.items?.map((entry) => itemV7({ ...entry, libraryRef: null })),
      partyMembers: v3.partyMembers?.map((member) => ({ ...member, conditions: [] })),
      allies: [],
      packs: [],
      homebrewPacks: [],
      homebrew: [],
    });
  });

  it('converts a version 4 file: default packs on campaigns, no library links, no packs or homebrew', () => {
    const parsed = parseBackup(V4_FILE);
    if (!parsed.ok) {
      throw new Error('Version 4 file should parse.');
    }
    const v4 = JSON.parse(V4_FILE) as Record<string, Json[]>;

    expect(parsed.backup).toEqual({
      ...v4,
      version: 9,
      companions: [],
      campaigns: v4.campaigns?.map((entry) => ({ ...entry, ...UPGRADED_PACK_DEFAULTS })),
      characters: v4.characters?.map((entry) =>
        characterV7({ ...entry, spells: (entry.spells as Json[]).map((spell) => ({ ...spell, libraryRef: null })) }),
      ),
      drafts: v4.drafts?.map(draftV7),
      items: v4.items?.map((entry) => itemV7({ ...entry, libraryRef: null })),
      packs: [],
      homebrewPacks: [],
      homebrew: [],
    });
  });

  it('reads back a converted version 4 file once written as version 9', () => {
    const parsed = parseBackup(V4_FILE);
    if (!parsed.ok) {
      throw new Error('Version 4 file should parse.');
    }

    expect(parseBackup(serializeBackup(parsed.backup, 20))).toEqual({
      ok: true,
      backup: { ...parsed.backup, exportedAt: 20 },
    });
  });

  it('converts a version 5 file with homebrew: a Homebrew pack, on in every campaign, links kept', () => {
    const parsed = parseBackup(V5_FILE);
    if (!parsed.ok) {
      throw new Error('Version 5 file should parse.');
    }
    const v5 = JSON.parse(V5_FILE) as Record<string, Json[]>;

    expect(parsed.backup).toEqual({
      ...v5,
      version: 9,
      companions: [],
      campaigns: [
        campaignV7({ ...v5.campaigns?.[0], packIds: ['srd-5.1', 'test-pack', 'homebrew', 'phb-2014'] }),
        campaignV7({ ...v5.campaigns?.[1], packIds: ['homebrew', 'phb-2014'] }),
      ],
      characters: v5.characters?.map(characterV7),
      drafts: v5.drafts?.map(draftV7),
      items: v5.items?.map(itemV7),
      homebrewPacks: [{ id: 'homebrew', name: 'Homebrew', createdAt: 1765000000000, updatedAt: 1765000000000 }],
      homebrew: v5.homebrew?.map((row) => ({
        ...row,
        entry: { ...(row.entry as Json), rule: null, effects: [], weapon: null, armor: null },
      })),
    });
  });

  it('converts a version 5 file without homebrew: no homebrew pack and campaigns as they were', () => {
    const v5: Json = { ...v5File(), homebrew: [] };
    const parsed = parse(v5);
    if (!parsed.ok) {
      throw new Error('Version 5 file should parse.');
    }

    expect(parsed.backup).toEqual({
      ...v5,
      version: 9,
      companions: [],
      campaigns: (v5.campaigns as Json[]).map((entry) => phbOn(campaignV7(entry))),
      characters: (v5.characters as Json[]).map(characterV7),
      drafts: (v5.drafts as Json[]).map(draftV7),
      items: (v5.items as Json[]).map(itemV7),
      homebrewPacks: [],
    });
  });

  it('reads back a converted version 5 file once written as version 9', () => {
    const parsed = parseBackup(V5_FILE);
    if (!parsed.ok) {
      throw new Error('Version 5 file should parse.');
    }

    expect(parseBackup(serializeBackup(parsed.backup, 20))).toEqual({
      ok: true,
      backup: { ...parsed.backup, exportedAt: 20 },
    });
  });

  it('converts a version 6 file: packs and homebrew reach pack format 2', () => {
    const file = validFile();
    const formatV1 = (row: Json) => ({
      ...row,
      entry: Object.fromEntries(
        Object.entries(row.entry as Json).filter(([key]) => !['effects', 'weapon', 'armor'].includes(key)),
      ),
    });
    const v6 = {
      ...without(file, 'companions'),
      version: 6,
      campaigns: (file.campaigns as Json[]).map((entry) => withoutKeys(entry, ['levelling', 'rollEachDart'])),
      characters: (file.characters as Json[]).map(characterV6),
      drafts: (file.drafts as Json[]).map((entry) => withoutKeys(entry, ['build'])),
      items: (file.items as Json[]).map((entry) => withoutKeys(entry, ['equipped', 'gear', 'chargesUsed', 'usesKept', 'madeFor'])),
      packs: [testPackV1(), testPackV1('second-pack', 3)],
      homebrew: (file.homebrew as Json[]).map(formatV1),
    };

    expect(parse(v6)).toEqual({
      ok: true,
      backup: {
        format: 'gefera-backup',
        version: 9,
        exportedAt: 10,
        ...data,
        campaigns: data.campaigns.map(withPhbPack),
        packs: [upgradePackV2(upgradePackV1(testPackV1())), upgradePackV2(upgradePackV1(testPackV1('second-pack', 3)))],
      },
    });
  });

  it('converts a version 8 file: the PHB on in every campaign that lacks it, nothing else changed', () => {
    const file = withRecord({ ...validFile(), version: 8 }, 'campaigns', 'c2', { packIds: ['phb-2014', 'homebrew'] });
    expect(parse(file)).toEqual({
      ok: true,
      backup: {
        format: 'gefera-backup',
        version: 9,
        exportedAt: 10,
        ...data,
        campaigns: [
          { ...campaign, packIds: ['srd-5.1', 'test-pack', 'removed-pack', 'phb-2014'] },
          { ...otherCampaign, packIds: ['phb-2014', 'homebrew'] },
        ],
      },
    });
  });

  it('carries the PHB pack like any other pack, also in a version 8 file', () => {
    const phb = testPack('phb-2014', 28);
    for (const version of [8, 9]) {
      const parsed = parse({ ...validFile(), version, packs: [phb] });
      expect(parsed.ok && parsed.backup.packs).toEqual([phb]);
    }
  });

  it('accepts packs of any format in a version 7 file, an older pack upgraded', () => {
    const v2 = { ...testPack('third-pack', 2), formatVersion: 2 };
    const parsed = parse({ ...validFile(), packs: [testPackV1(), testPack('second-pack', 3), v2] });
    expect(parsed.ok && parsed.backup.packs).toEqual([upgradePackV2(upgradePackV1(testPackV1())), testPack('second-pack', 3), testPack('third-pack', 2)]);
  });

  it.each<[string, (file: Json) => Json]>([
    ['homebrew packs', (f) => ({ ...f, homebrewPacks: [] })],
    ['homebrew on a campaign', (f) => withRecord(f, 'campaigns', 'c2', { packIds: ['homebrew'] })],
    ['homebrew outside the homebrew pack', (f) => ({ ...f, homebrew: [homebrewItem('lantern', 1, {}, 'homebrew-x')] })],
    ['a new homebrew pack id as a pack', (f) => ({ ...f, packs: [testPack('homebrew-x')] })],
  ])('rejects a version 5 file with %s', (_label, change) => {
    expect(parse(change(v5File()))).toEqual({ ok: false, reason: 'invalid' });
  });

  it('accepts play values at their limits', () => {
    const limits = {
      hitPoints: { current: 0, max: 31, temporary: 0 },
      spellSlots: Array.from({ length: 9 }, () => ({ max: 9, used: 9 })),
      pactSlots: { count: 9, level: 5, used: 9 },
      hitDice: { d6: { max: 5, used: 5 }, d8: { max: 5, used: 0 }, d10: { max: 5, used: 0 }, d12: { max: 5, used: 0 } },
      deathSaves: { successes: 3, failures: 3 },
      exhaustion: 6,
      conditions: [...CONDITIONS],
      concentration: 'c'.repeat(100),
    };
    expect(parse(withCharacter(validFile(), limits)).ok).toBe(true);
    expect(parse(withCharacter(validFile(), { spells: manySpells(300) })).ok).toBe(true);
    expect(parse(withCharacter(validFile(), { resources: manyResources(50) })).ok).toBe(true);
  });

  it('gives the tools of a version 2 draft no ability', () => {
    const v2 = JSON.parse(V2_FILE) as Json;
    const tools = [{ name: 'Lute', proficiency: 'proficient' }];
    const parsed = parse(withDraft(v2, { proficiencies: { tools, languages: [], armor: [], weapons: [] } }));

    expect(parsed.ok && parsed.backup.drafts[0]?.proficiencies.tools).toEqual([
      { name: 'Lute', proficiency: 'proficient', ability: null },
    ]);
  });

  it('accepts a tool with an ability and one without', () => {
    const tools = [
      { name: 'Lute', proficiency: 'proficient', ability: 'cha' },
      { name: 'Dice set', proficiency: 'expertise', ability: null },
    ];
    expect(parse(withProficiencies(validFile(), { tools })).ok).toBe(true);
  });

  it.each<[string, Json]>([
    ['standard array values in use', { abilityMethod: 'standardArray', abilityScores: { ...noScores, str: 15, cha: 8 } }],
    ['the whole standard array', { abilityMethod: 'standardArray', abilityScores: fullArray }],
    ['point buy at the budget', { abilityMethod: 'pointBuy', abilityScores: fullPointBuy }],
    ['point buy with a raised budget', { abilityMethod: 'pointBuy', pointBuyBudget: 54, abilityScores: allFifteen }],
    ['point buy with nothing spent and a budget of 0', { abilityMethod: 'pointBuy', pointBuyBudget: 0, abilityScores: noScores }],
    ['a budget of 99 while entering scores', { pointBuyBudget: 99 }],
    ['a budget below the scores while entering scores', { pointBuyBudget: 0, abilityScores: allFifteen }],
  ])('accepts a draft with %s', (_label, change) => {
    expect(parse(withDraft(validFile(), change)).ok).toBe(true);
  });

  it('rejects text that is not JSON', () => {
    expect(parseBackup('{nope')).toEqual({ ok: false, reason: 'invalid' });
  });

  it('accepts library links and pack switches that point nowhere', () => {
    const file = withRecord(validFile(), 'items', 'wand', {
      libraryRef: { packId: 'gone', entryId: 'gone:magic-item:wand' },
    });
    expect(parse(withRecord(file, 'campaigns', 'c2', { packIds: ['gone'], optionalRules: ['gone:rule:x'] })).ok).toBe(true);
  });

  it('accepts the SRD and PHB pack ids and the Feats rule on a campaign', () => {
    const file = withRecord(validFile(), 'campaigns', 'c1', {
      packIds: ['srd-5.1', 'phb-2014'],
      optionalRules: ['srd-5.1:rule:feats'],
      levelling: 'milestone',
    });
    expect(parse(file).ok).toBe(true);
  });

  it('reads pack and homebrew entries written before entries had a rule as having none', () => {
    const file = validFile();
    const noRule = (entry: Json) => without(entry, 'rule');
    const packs = (file.packs as Json[]).map((pack) => ({
      ...pack,
      entries: Object.fromEntries(
        Object.entries(pack.entries as Record<string, Json[]>).map(([key, list]) => [key, list.map(noRule)]),
      ),
    }));
    const homebrew = (file.homebrew as Json[]).map((row) => ({ ...row, entry: noRule(row.entry as Json) }));

    expect(parse(file).ok).toBe(true);
    expect(parse({ ...file, packs, homebrew })).toEqual(parse(file));
  });

  it('reads pack items written before items had a focus kind as having none', () => {
    const file = validFile();
    const packs = (file.packs as Json[]).map((pack) => {
      const entries = pack.entries as Record<string, Json[]>;
      return { ...pack, entries: { ...entries, items: entries.items?.map((entry) => without(entry, 'focus')) } };
    });
    const result = parse({ ...file, packs });

    expect(result.ok && result.backup.packs.flatMap((pack) => pack.entries.items.map((item) => item.focus))).toEqual([null, null]);
    expect(result).toEqual(parse(file));
  });

  it('reads pack subclasses written before subclasses had a title as titled by their name', () => {
    const file = validFile();
    const packs = (file.packs as Json[]).map((pack) => {
      const entries = pack.entries as Record<string, Json[]>;
      const subclasses = entries.subclasses?.map((entry) => without(entry, 'title'));
      return { ...pack, entries: { ...entries, subclasses } };
    });
    const result = parse({ ...file, packs });

    expect(result.ok && result.backup.packs.map((pack) => pack.entries.subclasses[0]?.title)).toEqual([
      'Champion',
      'Champion',
    ]);
  });

  it.each<[string, (file: Json) => Json]>([
    ['the bundled SRD pack', (f) => ({ ...f, packs: [testPack('srd-5.1')] })],
    ['homebrew tied to an optional rule', (f) => ({ ...f, homebrew: [homebrewItem('lantern', 1, { rule: 'srd-5.1:rule:feats' })] })],
    ['a homebrew pack', (f) => ({ ...f, packs: [testPack('homebrew')] })],
    ['a new homebrew pack id as a pack', (f) => ({ ...f, packs: [testPack('homebrew-x')] })],
    ['a homebrew pack twice', (f) => ({ ...f, homebrewPacks: [testHomebrewPack(), testHomebrewPack()] })],
    ['a homebrew pack outside homebrew', (f) => ({ ...f, homebrewPacks: [testHomebrewPack('test-book')] })],
    ['an invalid homebrew pack', (f) => ({ ...f, homebrewPacks: [testHomebrewPack('homebrew', '')] })],
    [
      '101 homebrew packs',
      (f) => ({ ...f, homebrewPacks: manyIds('homebrew-p', 101).map((packId) => testHomebrewPack(packId)) }),
    ],
    [
      'a homebrew entry without its pack',
      (f) => ({ ...f, homebrew: [homebrewItem('lantern', 1, {}, 'homebrew-gone')] }),
    ],
    ['a pack twice', (f) => ({ ...f, packs: [testPack(), testPack()] })],
    ['101 packs', (f) => ({ ...f, packs: manyIds('p', 101).map((packId) => testPack(packId)) })],
    ['10 001 homebrew entries', (f) => ({ ...f, homebrew: manyIds('l', 10_001).map((slug) => homebrewItem(slug, 1)) })],
    ['an invalid pack', (f) => ({ ...f, packs: [{ ...testPack(), version: 0 }] })],
    ['a homebrew entry twice', (f) => ({ ...f, homebrew: [homebrewItem('lantern', 1), homebrewItem('lantern', 2)] })],
    ['a homebrew entry of another pack', (f) => ({ ...f, homebrew: [{ ...homebrewItem('lantern', 1), packId: 'test-pack' }] })],
    [
      'a homebrew id that is not its entry id',
      (f) => ({ ...f, homebrew: [{ ...homebrewItem('lantern', 1), id: 'homebrew:magic-item:other' }] }),
    ],
    ['a pack id twice on a campaign', (f) => withRecord(f, 'campaigns', 'c1', { packIds: ['srd-5.1', 'srd-5.1'] })],
    ['an invalid pack id on a campaign', (f) => withRecord(f, 'campaigns', 'c1', { packIds: ['SRD'] })],
    ['101 packs on a campaign', (f) => withRecord(f, 'campaigns', 'c1', { packIds: manyIds('p', 101) })],
    ['an optional rule that is no rule id', (f) => withRecord(f, 'campaigns', 'c1', { optionalRules: ['test-pack:feat:x'] })],
    ['an optional rule twice', (f) => withRecord(f, 'campaigns', 'c1', { optionalRules: ['p:rule:x', 'p:rule:x'] })],
    ['101 optional rules', (f) => withRecord(f, 'campaigns', 'c1', { optionalRules: manyIds('p:rule:r', 101) })],
    ['a library link outside its pack', (f) => withRecord(f, 'items', 'wand', { libraryRef: { packId: 'a', entryId: 'b:item:x' } })],
    ['a library link with an unknown key', (f) => withRecord(f, 'items', 'wand', { libraryRef: { packId: 'a', entryId: 'a:x', page: 1 } })],
    ['a spell link without its pack', (f) => withCharacter(f, { spells: [{ ...spellJson('s9'), libraryRef: { entryId: 'a:spell:x' } }] })],
  ])('rejects a version 6 file with %s', (_label, change) => {
    expect(parse(change(validFile()))).toEqual({ ok: false, reason: 'invalid' });
  });

  it('accepts homebrew packs on a campaign, and 100 homebrew packs', () => {
    expect(parse(withRecord(validFile(), 'campaigns', 'c1', { packIds: ['homebrew', 'homebrew-ours'] })).ok).toBe(true);
    const homebrewPacks = manyIds('homebrew-p', 100).map((packId) => testHomebrewPack(packId));
    expect(parse({ ...validFile(), homebrewPacks, homebrew: [] }).ok).toBe(true);
  });

  it('accepts 100 packs and 100 optional rules on a campaign', () => {
    const file = withRecord(validFile(), 'campaigns', 'c1', {
      packIds: manyIds('p', 100),
      optionalRules: manyIds('p:rule:r', 100),
      levelling: 'milestone',
    });
    expect(parse(file).ok).toBe(true);
  });

  it('rejects a newer version', () => {
    expect(parse({ ...validFile(), version: 10 })).toEqual({ ok: false, reason: 'newer-version' });
  });

  it('rejects a version 1 file with version 2 fields', () => {
    const v1 = JSON.parse(V1_FILE) as Json;
    expect(parse({ ...v1, drafts: [] })).toEqual({ ok: false, reason: 'invalid' });
    expect(parse(withCharacter(v1, { archived: false }))).toEqual({ ok: false, reason: 'invalid' });
  });

  it('rejects a version 2 file without drafts or without the new character fields', () => {
    expect(parse(without(JSON.parse(V2_FILE) as Json, 'drafts'))).toEqual({ ok: false, reason: 'invalid' });
    expect(parse({ ...(JSON.parse(V1_FILE) as Json), version: 2, drafts: [] })).toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('rejects a version 2 file with version 3 fields', () => {
    const v2 = JSON.parse(V2_FILE) as Json;
    expect(parse({ ...v2, items: [] })).toEqual({ ok: false, reason: 'invalid' });
    expect(parse(withCharacter(v2, { attunementLimit: 3 }))).toEqual({ ok: false, reason: 'invalid' });
  });

  it.each(['items', 'places', 'partyMembers', 'notes'])('rejects a version 3 file without %s', (key) => {
    expect(parse(without(v3File(), key))).toEqual({ ok: false, reason: 'invalid' });
  });

  it.each(['items', 'places', 'partyMembers', 'notes', 'allies', 'packs', 'homebrewPacks', 'homebrew'])(
    'rejects a version 6 file without %s',
    (key) => {
      expect(parse(without(validFile(), key))).toEqual({ ok: false, reason: 'invalid' });
    },
  );

  it('rejects a version 4 file with version 5 fields', () => {
    const v4 = JSON.parse(V4_FILE) as Json;
    const spells = (characterOf(v4).spells as Json[]).map((spell) => ({ ...spell, libraryRef: null }));
    expect(parse({ ...v4, packs: [] })).toEqual({ ok: false, reason: 'invalid' });
    expect(parse({ ...v4, homebrew: [] })).toEqual({ ok: false, reason: 'invalid' });
    expect(parse(withRecord(v4, 'campaigns', 'c1', PACK_DEFAULTS))).toEqual({ ok: false, reason: 'invalid' });
    expect(parse(withCharacter(v4, { spells }))).toEqual({ ok: false, reason: 'invalid' });
    expect(parse(withRecord(v4, 'items', 'i1', { libraryRef: null }))).toEqual({ ok: false, reason: 'invalid' });
  });

  it.each(['packIds', 'optionalRules'])('rejects a version 6 campaign without %s', (key) => {
    const file = validFile();
    const campaigns = (file.campaigns as Json[]).map((entry) => without(entry, key));
    expect(parse({ ...file, campaigns })).toEqual({ ok: false, reason: 'invalid' });
  });

  it('rejects a version 6 spell or item without a library link field', () => {
    const file = validFile();
    const spells = (characterOf(file).spells as Json[]).map((spell) => without(spell, 'libraryRef'));
    expect(parse(withCharacter(file, { spells }))).toEqual({ ok: false, reason: 'invalid' });
    const items = (file.items as Json[]).map((entry) => without(entry, 'libraryRef'));
    expect(parse({ ...file, items })).toEqual({ ok: false, reason: 'invalid' });
  });

  it('rejects a version 3 file with version 4 fields', () => {
    const v3 = v3File();
    expect(parse({ ...v3, allies: [] })).toEqual({ ok: false, reason: 'invalid' });
    expect(parse(withCharacter(v3, { exhaustion: 0 }))).toEqual({ ok: false, reason: 'invalid' });
    expect(parse(withRecord(v3, 'partyMembers', 'm1', { conditions: [] }))).toEqual({ ok: false, reason: 'invalid' });
  });

  it.each(Object.keys(NO_PLAY).filter((key) => !['states', 'statePicks', 'extraSlots', 'formHitPoints', 'recentForms'].includes(key)))('rejects a version 6 character without %s', (key) => {
    const file = validFile();
    expect(parse({ ...file, characters: [without(characterOf(file), key)] })).toEqual({ ok: false, reason: 'invalid' });
  });

  it('rejects a version 6 party member without conditions', () => {
    const file = validFile();
    const members = (file.partyMembers as Json[]).map((member) => without(member, 'conditions'));
    expect(parse({ ...file, partyMembers: members })).toEqual({ ok: false, reason: 'invalid' });
  });

  it('rejects a version 6 file with what only early version 3 files lacked', () => {
    const file = validFile();
    const tools = [{ name: 'Lute', proficiency: 'proficient' }];
    expect(parse(withProficiencies(file, { tools }))).toEqual({ ok: false, reason: 'invalid' });
    expect(parse({ ...file, drafts: [without((file.drafts as Json[])[0] as Json, 'abilityMethod')] })).toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('rejects a version 2 file with a tool ability or a draft method', () => {
    const v2 = JSON.parse(V2_FILE) as Json;
    const tools = [{ name: "Thieves' tools", proficiency: 'expertise', ability: null }];
    expect(parse(withProficiencies(v2, { tools }))).toEqual({ ok: false, reason: 'invalid' });
    expect(parse(withDraft(v2, { abilityMethod: 'manual', pointBuyBudget: 27 }))).toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('gives a version 3 file from before tool abilities and ability score methods their defaults', () => {
    const file = v3File();
    const earlyDraft = without(without((file.drafts as Json[])[0] as Json, 'abilityMethod'), 'pointBuyBudget');
    const tools = [{ name: 'Lute', proficiency: 'proficient' }];
    const early = withProficiencies(
      { ...file, drafts: [{ ...earlyDraft, proficiencies: { tools, languages: [], armor: [], weapons: [] } }] },
      { tools },
    );
    const parsed = parse(early);
    if (!parsed.ok) {
      throw new Error('Early version 3 file should parse.');
    }

    expect(parsed.backup.characters[0]?.proficiencies.tools).toEqual([
      { name: 'Lute', proficiency: 'proficient', ability: null },
    ]);
    expect(parsed.backup.drafts[0]).toMatchObject({
      abilityMethod: 'manual',
      pointBuyBudget: 27,
      proficiencies: { tools: [{ name: 'Lute', proficiency: 'proficient', ability: null }] },
    });
  });

  it.each(['abilityMethod', 'pointBuyBudget'])('fills a version 3 draft without %s', (key) => {
    const file = v3File();
    const parsed = parse({ ...file, drafts: [without((file.drafts as Json[])[0] as Json, key)] });

    expect(parsed.ok && parsed.backup.drafts[0]).toMatchObject({ abilityMethod: 'manual', pointBuyBudget: 27 });
  });

  it('checks a point-buy draft without a budget against the default budget', () => {
    const file = v3File();
    const pointBuy = without(
      { ...((file.drafts as Json[])[0] as Json), abilityMethod: 'pointBuy', abilityScores: fullPointBuy },
      'pointBuyBudget',
    );
    expect(parse({ ...file, drafts: [pointBuy] }).ok).toBe(true);
    expect(parse({ ...file, drafts: [{ ...pointBuy, abilityScores: { ...fullPointBuy, int: 9 } }] })).toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it.each(['attunementLimit', 'coins'])('rejects a version 3 character without %s', (key) => {
    const file = v3File();
    expect(parse({ ...file, characters: [without(characterOf(file), key)] })).toEqual({ ok: false, reason: 'invalid' });
  });

  it.each([
    ['wrong format', (f: Json) => ({ ...f, format: 'other' })],
    ['version 0', (f: Json) => ({ ...f, version: 0 })],
    ['version as text', (f: Json) => ({ ...f, version: '2' })],
    ['unknown top-level key', (f: Json) => ({ ...f, extra: 1 })],
    ['unknown character key', (f: Json) => withCharacter(f, { extra: 1 })],
    [
      'ability score 31',
      (f: Json) => withCharacter(f, { abilityScores: { ...(characterOf(f).abilityScores as Json), str: 31 } }),
    ],
    [
      'total level 21',
      (f: Json) =>
        withCharacter(f, {
          classes: [
            { name: 'A', level: 11 },
            { name: 'B', level: 10 },
          ],
        }),
    ],
    ['zero classes', (f: Json) => withCharacter(f, { classes: [] })],
    ['duplicate campaign ids', (f: Json) => ({ ...f, campaigns: [campaign, campaign] })],
    ['duplicate character ids', (f: Json) => ({ ...f, characters: [character, character] })],
    ['unknown campaign', (f: Json) => withCharacter(f, { campaignId: 'missing' })],
    [
      'missing skill',
      (f: Json) => {
        const skills = { ...(characterOf(f).skills as Json) };
        delete skills.acrobatics;
        return withCharacter(f, { skills });
      },
    ],
    ['extra skill', (f: Json) => withCharacter(f, { skills: { ...(characterOf(f).skills as Json), flying: 'none' } })],
    ['name of spaces', (f: Json) => ({ ...f, campaigns: [{ ...campaign, name: '   ' }] })],
    ['name with outer spaces', (f: Json) => ({ ...f, campaigns: [{ ...campaign, name: ' Campaign' }] })],
    ['fractional hit points', (f: Json) => withCharacter(f, { hitPoints: { current: 1.5, max: 2, temporary: 0 } })],
    ['archived as text', (f: Json) => withCharacter(f, { archived: 'yes' })],
    ['draft with an unknown campaign', (f: Json) => withDraft(f, { campaignId: 'missing' })],
    ['duplicate draft ids', (f: Json) => ({ ...f, drafts: [draft, draft] })],
    [
      'draft with total level 21',
      (f: Json) =>
        withDraft(f, {
          classes: [
            { name: 'A', level: 20 },
            { name: 'B', level: 1 },
          ],
        }),
    ],
    [
      'draft with 21 class rows',
      (f: Json) => withDraft(f, { classes: Array.from({ length: 21 }, () => ({ name: '', level: null })) }),
    ],
    ['draft with a name of spaces', (f: Json) => withDraft(f, { name: '  ' })],
    ['draft with current hit points', (f: Json) => withDraft(f, { hitPoints: { current: 1, max: null } })],
    ['draft without armor class', (f: Json) => withDraft(f, { armorClass: undefined })],
    ['empty entry', (f: Json) => withProficiencies(f, { languages: [''] })],
    ['over-long entry', (f: Json) => withProficiencies(f, { armor: ['a'.repeat(101)] })],
    ['untrimmed entry', (f: Json) => withProficiencies(f, { weapons: ['Rapiers '] })],
    [
      '51 entries',
      (f: Json) => withProficiencies(f, { languages: Array.from({ length: 51 }, (_, index) => `L${String(index)}`) }),
    ],
    [
      '51 tools',
      (f: Json) =>
        withProficiencies(f, {
          tools: Array.from({ length: 51 }, (_, index) => ({ name: `T${String(index)}`, proficiency: 'proficient', ability: null })),
        }),
    ],
    ['tool with level none', (f: Json) => withProficiencies(f, { tools: [{ name: 'Lute', proficiency: 'none', ability: null }] })],
    [
      'tool with an untrimmed name',
      (f: Json) => withProficiencies(f, { tools: [{ name: ' Lute', proficiency: 'proficient', ability: null }] }),
    ],
    [
      'a tool with an unknown ability',
      (f: Json) => withProficiencies(f, { tools: [{ name: 'Lute', proficiency: 'proficient', ability: 'luck' }] }),
    ],
    ['a draft with an unknown method', (f: Json) => withDraft(f, { abilityMethod: 'rolled' })],
    ['a draft with a budget of 100', (f: Json) => withDraft(f, { pointBuyBudget: 100 })],
    ['a draft with a budget of -1', (f: Json) => withDraft(f, { pointBuyBudget: -1 })],
    ['a draft with a fractional budget', (f: Json) => withDraft(f, { pointBuyBudget: 27.5 })],
    [
      'a draft with a standard array value used twice',
      (f: Json) => withDraft(f, { abilityMethod: 'standardArray', abilityScores: { ...noScores, str: 15, cha: 15 } }),
    ],
    [
      'a draft with a value outside the standard array',
      (f: Json) => withDraft(f, { abilityMethod: 'standardArray', abilityScores: { ...noScores, str: 11 } }),
    ],
    [
      'a point-buy draft over its budget',
      (f: Json) => withDraft(f, { abilityMethod: 'pointBuy', abilityScores: { ...fullPointBuy, int: 9 } }),
    ],
    [
      'a point-buy draft over a lowered budget',
      (f: Json) => withDraft(f, { abilityMethod: 'pointBuy', pointBuyBudget: 26, abilityScores: fullPointBuy }),
    ],
    [
      'a point-buy draft with a score of 16',
      (f: Json) =>
        withDraft(f, { abilityMethod: 'pointBuy', pointBuyBudget: 99, abilityScores: { ...noScores, str: 16 } }),
    ],
    [
      'a point-buy draft with a score of 7',
      (f: Json) => withDraft(f, { abilityMethod: 'pointBuy', abilityScores: { ...noScores, str: 7 } }),
    ],
    [
      'missing proficiency list',
      (f: Json) => withCharacter(f, { proficiencies: { tools: [], languages: [], armor: [] } }),
    ],
    ['attunement limit 21', (f: Json) => withCharacter(f, { attunementLimit: 21 })],
    ['negative coins', (f: Json) => withCharacter(f, { coins: { ...noCoins(), gp: -1 } })],
    ['a missing coin', (f: Json) => withCharacter(f, { coins: { cp: 0, sp: 0, ep: 0, gp: 0 } })],
    ['an item held by an unknown character', (f: Json) => holdRing(f, { kind: 'character', id: 'nobody' })],
    ['an item held by a character of another campaign', (f: Json) => holdRing(f, { kind: 'character', id: 'h2' })],
    ['an item held by a draft', (f: Json) => holdRing(f, { kind: 'character', id: 'd1' })],
    ['an item at an unknown place', (f: Json) => holdRing(f, { kind: 'place', id: 'nowhere' })],
    ['an item at a place of another campaign', (f: Json) => holdRing(f, { kind: 'place', id: 'p2' })],
    ['an item in an unknown container', (f: Json) => holdRing(f, { kind: 'container', id: 'nothing' })],
    ['an item in a non-container', (f: Json) => holdRing(f, { kind: 'container', id: 'arrows' })],
    ['an item held by itself', (f: Json) => holdRing(f, { kind: 'container', id: 'ring' })],
    ['an unknown holder kind', (f: Json) => holdRing(f, { kind: 'pocket', id: 'h1' })],
    [
      'a container in a container',
      (f: Json) =>
        withRecord(withRecord(f, 'items', 'arrows', { isContainer: true, quantity: 1 }), 'items', 'box', {
          holder: { kind: 'container', id: 'arrows' },
        }),
    ],
    [
      'an item in a container that is in a container',
      (f: Json) =>
        withRecord(withRecord(f, 'items', 'ring', { isContainer: true, attuned: false }), 'items', 'box', {
          holder: { kind: 'container', id: 'ring' },
        }),
    ],
    ['an item of another campaign than its holder', (f: Json) => withRecord(f, 'items', 'ring', { campaignId: 'c2' })],
    ['contents weightless without a container', (f: Json) => withRecord(f, 'items', 'ring', { contentsWeightless: true })],
    ['a container quantity of 2', (f: Json) => withRecord(f, 'items', 'box', { quantity: 2 })],
    ['attuned without needing attunement', (f: Json) => withRecord(f, 'items', 'ring', { needsAttunement: false })],
    ['attuned with quantity 2', (f: Json) => withRecord(f, 'items', 'ring', { quantity: 2 })],
    ['a weight of 1.5 hundredths', (f: Json) => withRecord(f, 'items', 'rope', { weightHundredths: 1.5 })],
    ['a weight over 9,999.99 lb', (f: Json) => withRecord(f, 'items', 'rope', { weightHundredths: 1_000_000 })],
    ['quantity 0', (f: Json) => withRecord(f, 'items', 'arrows', { quantity: 0 })],
    ['quantity 10,000', (f: Json) => withRecord(f, 'items', 'arrows', { quantity: 10_000 })],
    ['an unknown value coin', (f: Json) => withRecord(f, 'items', 'ring', { value: { amount: 1, coin: 'xp' } })],
    ['an untrimmed item name', (f: Json) => withRecord(f, 'items', 'rope', { name: ' Rope' })],
    ['an empty item name', (f: Json) => withRecord(f, 'items', 'rope', { name: '' })],
    ['untrimmed item notes', (f: Json) => withRecord(f, 'items', 'rope', { notes: 'Long ' })],
    ['item notes over 2,000 characters', (f: Json) => withRecord(f, 'items', 'rope', { notes: 'a'.repeat(2_001) })],
    ['an unknown item key', (f: Json) => withRecord(f, 'items', 'rope', { extra: 1 })],
    ['an item without a campaign', (f: Json) => withRecord(f, 'items', 'arrows', { campaignId: 'missing' })],
    ['duplicate item ids', (f: Json) => duplicated(f, 'items')],
    ['a place without a campaign', (f: Json) => withRecord(f, 'places', 'p1', { campaignId: 'missing' })],
    ['a place with coins over 999,999', (f: Json) => withRecord(f, 'places', 'p1', { coins: { ...noCoins(), cp: 1_000_000 } })],
    ['an untrimmed place name', (f: Json) => withRecord(f, 'places', 'p1', { name: 'Inn ' })],
    ['duplicate place ids', (f: Json) => duplicated(f, 'places')],
    ['party max hit points 0', (f: Json) => withRecord(f, 'partyMembers', 'm2', { hitPoints: { current: 0, max: 0 } })],
    ['party current hit points 1,000', (f: Json) => withRecord(f, 'partyMembers', 'm2', { hitPoints: { current: 1_000, max: 44 } })],
    ['party armor class 100', (f: Json) => withRecord(f, 'partyMembers', 'm2', { armorClass: 100 })],
    ['an untrimmed party class', (f: Json) => withRecord(f, 'partyMembers', 'm2', { className: 'Fighter ' })],
    ['a party member without a campaign', (f: Json) => withRecord(f, 'partyMembers', 'm1', { campaignId: 'missing' })],
    ['duplicate party member ids', (f: Json) => duplicated(f, 'partyMembers')],
    ['a note about a missing place', (f: Json) => aboutN3(f, { kind: 'place', id: 'nowhere' })],
    ['a note about a missing item', (f: Json) => aboutN3(f, { kind: 'item', id: 'nothing' })],
    ['a note about a missing party member', (f: Json) => aboutN3(f, { kind: 'partyMember', id: 'nobody' })],
    ['a note about a character of another campaign', (f: Json) => aboutN3(f, { kind: 'character', id: 'h2' })],
    ['a note about a place of another campaign', (f: Json) => aboutN3(f, { kind: 'place', id: 'p2' })],
    ['a note about a draft', (f: Json) => aboutN3(f, { kind: 'character', id: 'd1' })],
    ['a note about an unknown kind', (f: Json) => aboutN3(f, { kind: 'weather', id: 'p1' })],
    ['a campaign note with an id', (f: Json) => aboutN3(f, { kind: 'campaign', id: 'c1' })],
    ['a session note without a date', (f: Json) => aboutN3(f, { kind: 'session' })],
    ['a session date that does not exist', (f: Json) => aboutN3(f, { kind: 'session', date: '2026-02-30' })],
    ['a session date in another format', (f: Json) => aboutN3(f, { kind: 'session', date: '1/12/2026' })],
    ['an empty note text', (f: Json) => withRecord(f, 'notes', 'n1', { text: '' })],
    ['an untrimmed note text', (f: Json) => withRecord(f, 'notes', 'n1', { text: ' Text' })],
    ['an untrimmed note title', (f: Json) => withRecord(f, 'notes', 'n1', { title: 'Plot ' })],
    ['a note title over 100 characters', (f: Json) => withRecord(f, 'notes', 'n1', { title: 'a'.repeat(101) })],
    ['a note without a campaign', (f: Json) => withRecord(f, 'notes', 'n1', { campaignId: 'missing' })],
    ['duplicate note ids', (f: Json) => duplicated(f, 'notes')],
  ])('rejects %s', (_label, change) => {
    expect(parse(change(validFile()))).toEqual({ ok: false, reason: 'invalid' });
  });
});

describe('parseBackup on play values', () => {
  it.each<[string, Json]>([
    ['8 slot levels', { spellSlots: Array.from({ length: 8 }, () => ({ max: 0, used: 0 })) }],
    ['10 slot levels', { spellSlots: Array.from({ length: 10 }, () => ({ max: 0, used: 0 })) }],
    ['a slot used over its maximum', { spellSlots: slotsWith({ max: 2, used: 3 }) }],
    ['a slot maximum of 10', { spellSlots: slotsWith({ max: 10, used: 0 }) }],
    ['a negative slot use', { spellSlots: slotsWith({ max: 2, used: -1 }) }],
    ['pact slots used over their count', { pactSlots: { count: 1, level: 1, used: 2 } }],
    ['a pact slot level of 6', { pactSlots: { count: 1, level: 6, used: 0 } }],
    ['a pact slot level of 0', { pactSlots: { count: 0, level: 0, used: 0 } }],
    ['10 pact slots', { pactSlots: { count: 10, level: 1, used: 0 } }],
    ['a resource used over its maximum', { resources: [{ ...resourceJson('r1'), used: 5 }] }],
    ['a resource maximum of 0', { resources: [{ ...resourceJson('r1'), max: 0, used: 0 }] }],
    ['a resource maximum of 1,000', { resources: [{ ...resourceJson('r1'), max: 1_000 }] }],
    ['duplicate resource ids', { resources: [resourceJson('r1'), resourceJson('r1')] }],
    ['an empty resource name', { resources: [{ ...resourceJson('r1'), name: '' }] }],
    ['an untrimmed resource name', { resources: [{ ...resourceJson('r1'), name: 'Ki ' }] }],
    ['51 resources', { resources: manyResources(51) }],
    ['an unknown recovery', { resources: [withRecovery({ on: 'midnight', amount: { kind: 'all' } })] }],
    ['a fixed recovery of 0', { resources: [withRecovery({ on: 'dawn', amount: { kind: 'fixed', amount: 0 } })] }],
    [
      'a short-rest recovery with a short-rest part',
      { resources: [withRecovery({ on: 'shortRest', amount: { kind: 'all' }, onShortRest: 1 })] },
    ],
    [
      'a long-rest recovery without a short-rest part',
      { resources: [withRecovery({ on: 'longRest', amount: { kind: 'all' } })] },
    ],
    [
      'a long-rest recovery with 0 back on a short rest',
      { resources: [withRecovery({ on: 'longRest', amount: { kind: 'all' }, onShortRest: 0 })] },
    ],
    ['a manual recovery with an amount', { resources: [withRecovery({ on: 'manual', amount: { kind: 'all' } })] }],
    ['duplicate spell ids', { spells: [spellJson('s1'), spellJson('s1')] }],
    ['301 spells', { spells: manySpells(301) }],
    ['a spell of level 10', { spells: [{ ...spellJson('s1'), level: 10 }] }],
    ['an empty spell name', { spells: [{ ...spellJson('s1'), name: '' }] }],
    ['spell notes over 500 characters', { spells: [{ ...spellJson('s1'), notes: 'a'.repeat(501) }] }],
    ['untrimmed spell notes', { spells: [{ ...spellJson('s1'), notes: 'Note ' }] }],
    ['hit dice used over their maximum', { hitDice: { ...emptyPlayFields().hitDice, d6: { max: 1, used: 2 } } }],
    [
      '21 hit dice in all',
      { hitDice: { ...emptyPlayFields().hitDice, d6: { max: 11, used: 0 }, d8: { max: 10, used: 0 } } },
    ],
    [
      'a missing hit die size',
      { hitDice: { d6: { max: 0, used: 0 }, d8: { max: 0, used: 0 }, d10: { max: 0, used: 0 } } },
    ],
    ['a d4 hit die', { hitDice: { ...emptyPlayFields().hitDice, d4: { max: 1, used: 0 } } }],
    ['a condition twice', { conditions: ['prone', 'prone'] }],
    ['an unknown condition', { conditions: ['sleepy'] }],
    ['exhaustion 7', { exhaustion: 7 }],
    ['negative exhaustion', { exhaustion: -1 }],
    ['death saves with hit points left', { deathSaves: { successes: 1, failures: 0 } }],
    [
      '4 death save failures',
      { hitPoints: { current: 0, max: 31, temporary: 0 }, deathSaves: { successes: 0, failures: 4 } },
    ],
    ['an empty concentration', { concentration: '' }],
    ['an untrimmed concentration', { concentration: ' Bless' }],
    ['a concentration over 100 characters', { concentration: 'c'.repeat(101) }],
  ])('rejects a character with %s', (_label, change) => {
    expect(parse(withCharacter(validFile(), change))).toEqual({ ok: false, reason: 'invalid' });
  });

  it.each<[string, Json]>([
    ['an unknown condition', { conditions: ['sleepy'] }],
    ['a condition twice', { conditions: ['prone', 'prone'] }],
  ])('rejects a party member with %s', (_label, change) => {
    expect(parse(withRecord(validFile(), 'partyMembers', 'm2', change))).toEqual({ ok: false, reason: 'invalid' });
  });

  it.each<[string, Json]>([
    ['no campaign', { campaignId: 'missing' }],
    ['max hit points 0', { hitPoints: { current: 0, max: 0, temporary: 0 } }],
    ['armour class 100', { armorClass: 100 }],
    ['an initiative bonus of 21', { initiativeBonus: 21 }],
    ['an initiative bonus of -11', { initiativeBonus: -11 }],
    ['a speed over 100 characters', { speed: 's'.repeat(101) }],
    ['an untrimmed speed', { speed: '30 ft. ' }],
    ['an attack without a name', { attacks: [{ name: '', toHit: 1, damage: '' }] }],
    ['an attack with a fractional bonus', { attacks: [{ name: 'Bite', toHit: 1.5, damage: '' }] }],
    ['21 attacks', { attacks: Array.from({ length: 21 }, () => ({ name: 'Bite', toHit: null, damage: '' })) }],
    ['about over 2,000 characters', { about: 'a'.repeat(2_001) }],
    ['set aside as text', { setAside: 'yes' }],
    ['a condition twice', { conditions: ['prone', 'prone'] }],
    ['an unknown key', { extra: 1 }],
  ])('rejects an ally with %s', (_label, change) => {
    expect(parse(withRecord(validFile(), 'allies', 'a1', change))).toEqual({ ok: false, reason: 'invalid' });
  });

  it('rejects duplicate ally ids', () => {
    expect(parse(duplicated(validFile(), 'allies'))).toEqual({ ok: false, reason: 'invalid' });
  });
});

describe('parseBackup on companions', () => {
  const withCompanions: BackupData = {
    ...data,
    characters: [{ ...character, formHitPoints: { current: 34 }, recentForms: ['brown-bear', 'wolf'] }, stranger],
    companions: [familiar, steed],
  };

  function companionFile(): Json {
    return JSON.parse(serializeBackup(withCompanions, 10)) as Json;
  }

  it('carries companions, the form pool and the recent forms', () => {
    expect(parseBackup(serializeBackup(withCompanions, 10))).toEqual({
      ok: true,
      backup: { format: 'gefera-backup', version: 9, exportedAt: 10, ...withCompanions },
    });
  });

  it('reads a version 7 file as having no companions and no character in a form', () => {
    expect(parse(v7File())).toEqual({
      ok: true,
      backup: { format: 'gefera-backup', version: 9, exportedAt: 10, ...data, campaigns: data.campaigns.map(withPhbPack) },
    });
    expect(parse({ ...v7File(), companions: [] })).toEqual({ ok: false, reason: 'invalid' });
  });

  it('rejects a version 8 or 9 file without companions', () => {
    expect(parse(without(companionFile(), 'companions'))).toEqual({ ok: false, reason: 'invalid' });
    expect(parse({ ...without(companionFile(), 'companions'), version: 8 })).toEqual({ ok: false, reason: 'invalid' });
  });

  it('reads a version 8 character without recent forms as having none', () => {
    const file = companionFile();
    const parsed = parse({ ...file, characters: (file.characters as Json[]).map((each) => without(each, 'recentForms')) });
    expect(parsed.ok && parsed.backup.characters.map((each) => each.recentForms)).toEqual([[], []]);
  });

  it.each<[string, Json]>([
    ['a form pool of 1,000', { formHitPoints: { current: 1_000 } }],
    ['form temporary hit points', { formHitPoints: { current: 1, temporary: 0 } }],
    ['a form pool with a maximum', { formHitPoints: { current: 1, max: 1 } }],
    ['11 recent forms', { recentForms: Array.from({ length: 11 }, (_, index) => `beast-${String(index)}`) }],
    ['a recent form twice', { recentForms: ['wolf', 'wolf'] }],
    ['a recent form that is no slug', { recentForms: ['Brown Bear'] }],
  ])('rejects a character with %s', (_label, change) => {
    expect(parse(withCharacter(companionFile(), change))).toEqual({ ok: false, reason: 'invalid' });
  });

  it.each<[string, Json]>([
    ['a missing owner', { characterId: 'missing' }],
    ['an owner of another campaign', { characterId: 'h2' }],
    ['a missing campaign', { campaignId: 'missing' }],
    ['a grant without a companion id', { grant: 'srd-5.1:feature:pact-of-the-chain' }],
    ['a role no grant has', { role: 'pet' }],
    ['a missing role field', { role: undefined }],
    ['a state without its entry', { state: '#riptide' }],
    ['a missing state field', { state: undefined }],
    ['a type no creature has', { creatureType: 'pet' }],
    ['a missing type field', { creatureType: undefined }],
    ['an empty nickname', { nickname: '' }],
    ['an untrimmed nickname', { nickname: 'Grey ' }],
    ['a missing form names field', { formNames: undefined }],
    ['a form name for its current form', { formNames: [{ form: wolf.id, name: 'Grey' }] }],
    ['a form named twice', { formNames: [{ form: 'srd-5.1:creature:owl', name: 'Grey' }, { form: 'srd-5.1:creature:owl', name: null }] }],
    ['a cast level of 0', { castLevel: 0 }],
    ['a cast level of 10', { castLevel: 10 }],
    ['current hit points of 1,000', { hitPoints: { current: 1_000, max: 11, temporary: 0 } }],
    ['hit points without a maximum', { hitPoints: { current: 4, temporary: 0 } }],
    ['an unknown condition', { conditions: ['sleepy'] }],
    ['a condition twice', { conditions: ['prone', 'prone'] }],
    ['exhaustion 7', { exhaustion: 7 }],
    ['uses of an attack without uses', { actionUses: { Bite: 1 } }],
    ['uses of an unknown action', { actionUses: { Roar: 1 } }],
    ['uses over the count', { actionUses: { Howl: 3 } }],
    ['a library link to another creature', { libraryRef: { packId: 'srd-5.1', entryId: 'srd-5.1:creature:imp' } }],
    ['an invalid creature', { creature: { ...wolf, size: 'enormous' } }],
    ['set aside as text', { setAside: 'yes' }],
    ['an unknown key', { extra: 1 }],
  ])('rejects a companion with %s', (_label, change) => {
    expect(parse(withRecord(companionFile(), 'companions', 'co1', change))).toEqual({ ok: false, reason: 'invalid' });
  });

  it('rejects duplicate companion ids', () => {
    expect(parse(duplicated(companionFile(), 'companions'))).toEqual({ ok: false, reason: 'invalid' });
  });
});

function manyIds(prefix: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => `${prefix}${String(index)}`);
}

function spellJson(id: string): Json {
  const flags = { prepared: false, alwaysPrepared: false, concentration: false, ritual: false };
  return { id, name: `Spell ${id}`, level: 1, ...flags, notes: '', libraryRef: null, source: null };
}

function resourceJson(id: string): Json {
  return { id, name: `Resource ${id}`, max: 4, used: 1, pool: false, source: null, recovery: { on: 'shortRest', amount: { kind: 'all' } } };
}

function withRecovery(recovery: Json): Json {
  return { ...resourceJson('r1'), recovery };
}

function manySpells(count: number): Json[] {
  return Array.from({ length: count }, (_, index) => spellJson(`s${String(index)}`));
}

function manyResources(count: number): Json[] {
  return Array.from({ length: count }, (_, index) => resourceJson(`r${String(index)}`));
}

function slotsWith(first: Json): Json[] {
  return [first, ...Array.from({ length: 8 }, () => ({ max: 0, used: 0 }))];
}

function holdRing(file: Json, holder: Json): Json {
  return withRecord(file, 'items', 'ring', { holder });
}

function aboutN3(file: Json, about: Json): Json {
  return withRecord(file, 'notes', 'n3', { about });
}

describe('backupFileName', () => {
  it('pads month and day in local time', () => {
    expect(backupFileName(new Date(2026, 0, 5, 12).getTime())).toBe('gefera-backup-2026-01-05.json');
    expect(backupFileName(new Date(2026, 11, 31, 12).getTime())).toBe('gefera-backup-2026-12-31.json');
  });
});
