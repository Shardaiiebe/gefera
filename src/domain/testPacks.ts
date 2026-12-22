import { readFileSync } from 'node:fs';
import {
  entryIdPrefix,
  HOMEBREW_PACK_ID,
  PACK_FORMAT,
  PACK_FORMAT_VERSION,
  type EntryBaseV1,
  type CreatureEntry,
  type EntryType,
  type HomebrewEntry,
  type HomebrewPack,
  type MagicItemEntry,
  type PackFile,
  type PackFileV1,
} from './pack';
import { parsePack } from './packSchema';
import { minimalProgression } from './packUpgrade';

function base(packId: string, type: EntryType, slug: string, name: string): EntryBaseV1 {
  return {
    id: `${entryIdPrefix(packId, type)}${slug}`,
    name,
    edition: '2014',
    source: { book: 'Test Book', page: 3 },
    facts: [{ label: 'Source', value: 'Made for tests' }],
    text: [{ kind: 'paragraph', lead: null, text: `${name} does what tests need.` }],
    rule: null,
  };
}

export const TEST_EXTRAS_PACK_ID = 'test-extras';
export const TEST_EXTRAS_PACK_PATH = 'src/domain/fixtures/test-extras.pack.json';

export function packFilePath(id: string): string {
  return id === TEST_EXTRAS_PACK_ID ? TEST_EXTRAS_PACK_PATH : `public/packs/${id}.json`;
}

let testExtras: PackFile | undefined;

// The made-up entries that complete the SRD for tests: subclasses, subraces, backgrounds, feats and a cantrip.
export function testExtrasPack(): PackFile {
  if (testExtras === undefined) {
    const result = parsePack(readFileSync(TEST_EXTRAS_PACK_PATH, 'utf8'));
    if (!result.ok) {
      throw new Error(`The test-extras pack is ${result.reason}.`);
    }
    testExtras = result.pack;
  }
  return testExtras;
}

// One entry of every type, all valid, as pack format 1 wrote them.
export function testPackV1(id = 'test-pack', version = 1): PackFileV1 {
  return {
    format: PACK_FORMAT,
    formatVersion: 1,
    id,
    name: 'Test pack',
    version,
    edition: '2014',
    source: { name: 'Test Book', url: 'https://example.com/test-book' },
    licence: { name: 'CC-BY-4.0', url: null },
    attribution: 'Made for tests.',
    notices: ['First notice.', 'Second notice.'],
    optionalRules: [
      { id: `${entryIdPrefix(id, 'rule')}flanking`, name: 'Flanking', text: [{ kind: 'list', items: ['Advantage'] }] },
    ],
    entries: {
      classes: [{ ...base(id, 'class', 'fighter', 'Fighter'), hitDie: 'd10', subclassTitle: 'Martial Archetype' }],
      subclasses: [{ ...base(id, 'subclass', 'champion', 'Champion'), class: 'fighter', title: 'The Champion' }],
      races: [base(id, 'race', 'elf', 'Elf')],
      subraces: [{ ...base(id, 'subrace', 'high-elf', 'High Elf'), parent: { type: 'race', slug: 'elf' } }],
      backgrounds: [
        {
          ...base(id, 'background', 'acolyte', 'Acolyte'),
          startingEquipment: [
            { name: 'Holy symbol', item: null, quantity: 1 },
            { name: 'Stick of incense', item: 'incense', quantity: 5 },
          ],
          startingCoins: { cp: 0, sp: 0, ep: 0, gp: 15, pp: 0 },
        },
      ],
      feats: [{ ...base(id, 'feat', 'grappler', 'Grappler'), prerequisite: 'Strength 13 or higher' }],
      features: [
        {
          ...base(id, 'feature', 'second-wind', 'Second Wind'),
          owner: { type: 'class', slug: 'fighter' },
          level: 1,
          parent: null,
        },
      ],
      spells: [
        {
          ...base(id, 'spell', 'fireball', 'Fireball'),
          level: 3,
          school: 'evocation',
          castingTime: '1 action',
          range: '150 feet',
          duration: 'Instantaneous',
          components: { verbal: true, somatic: true, material: 'A tiny ball of bat guano and sulfur' },
          concentration: false,
          ritual: false,
          classes: ['sorcerer', 'wizard'],
        },
      ],
      items: [
        {
          ...base(id, 'item', 'arrow', 'Arrows'),
          category: 'ammunition',
          weightHundredths: 100,
          value: { amount: 1, coin: 'gp' },
          bundle: 20,
          isContainer: false,
          contentsWeightless: false,
          contents: [],
        },
      ],
      magicItems: [
        {
          ...base(id, 'magic-item', 'wand-of-fireballs', 'Wand of Fireballs'),
          kind: 'wand',
          rarity: 'rare',
          attunement: { required: true, by: 'a spellcaster' },
          charges: { max: 7, recovery: { on: 'dawn', amount: { kind: 'entered' } } },
          weightHundredths: null,
          isContainer: false,
          contentsWeightless: false,
          variantOf: null,
        },
      ],
      tools: [
        {
          ...base(id, 'tool', 'thieves-tools', "Thieves' Tools"),
          category: 'other',
          ability: 'dex',
          weightHundredths: 100,
          value: { amount: 25, coin: 'gp' },
        },
      ],
      languages: [{ ...base(id, 'language', 'common', 'Common'), kind: 'standard', script: 'Common', speakers: 'Humans' }],
      references: [
        {
          ...base(id, 'reference', 'thieves-tools-uses', "Thieves' Tools Uses"),
          about: { type: 'tool', slug: 'thieves-tools' },
        },
      ],
    },
  };
}

// A wolf as the SRD prints it.
export function testCreature(packId = 'test-pack', slug = 'wolf', patch: Partial<CreatureEntry> = {}): CreatureEntry {
  return {
    ...base(packId, 'creature', slug, 'Wolf'),
    effects: [],
    size: 'medium',
    creatureType: 'beast',
    swarm: null,
    alignment: 'unaligned',
    armorClass: { value: 13, note: 'natural armor' },
    hitPoints: { average: 11, dice: { die: 'd8', count: 2 } },
    speed: { walk: 40 },
    scores: { str: 12, dex: 15, con: 12, int: 3, wis: 12, cha: 6 },
    saves: [],
    skills: [
      { skill: 'perception', bonus: 3 },
      { skill: 'stealth', bonus: 4 },
    ],
    senses: [],
    passivePerception: 13,
    languages: null,
    challenge: '1/4',
    proficiencyBonus: 2,
    vulnerabilities: [],
    resistances: [],
    immunities: [],
    conditionImmunities: [],
    traits: [{ name: 'Keen Hearing and Smell', text: 'The wolf has advantage on Wisdom (Perception) checks that rely on hearing or smell.' }],
    attacks: [
      {
        name: 'Bite',
        type: 'melee',
        toHit: 4,
        ability: 'dex',
        reach: 5,
        range: null,
        damage: [{ dice: '2d4', bonus: 2, type: 'piercing' }],
        text: 'If the target is a creature, it must succeed on a DC 11 Strength saving throw or be knocked prone.',
        uses: null,
      },
    ],
    actions: [],
    ...patch,
  };
}

// The same pack in the current format, with no effects and a creature.
export function testPack(id = 'test-pack', version = 1): PackFile {
  const { entries, ...header } = testPackV1(id, version);
  const none = { effects: [] };
  const noGear = { ...none, weapon: null, armor: null };
  return {
    ...header,
    formatVersion: PACK_FORMAT_VERSION,
    entries: {
      classes: entries.classes.map((entry) => ({ ...entry, ...none, progression: minimalProgression(['str', 'con']) })),
      subclasses: entries.subclasses.map((entry) => ({ ...entry, ...none, spellcasting: null })),
      races: entries.races.map((entry) => ({ ...entry, ...none, size: 'medium' })),
      subraces: entries.subraces.map((entry) => ({ ...entry, ...none, size: null })),
      backgrounds: entries.backgrounds.map((entry) => ({ ...entry, ...none })),
      feats: entries.feats.map((entry) => ({ ...entry, ...none, requires: null })),
      features: entries.features.map((entry) => ({ ...entry, ...none, requires: null })),
      spells: entries.spells.map((entry) => ({ ...entry, ...none })),
      items: entries.items.map((entry) => ({ ...entry, ...noGear, focus: null })),
      magicItems: entries.magicItems.map((entry) => ({ ...entry, ...noGear })),
      tools: entries.tools.map((entry) => ({ ...entry, ...none })),
      languages: entries.languages.map((entry) => ({ ...entry, ...none })),
      creatures: [testCreature(id)],
      references: entries.references.map((entry) => ({ ...entry, ...none })),
    },
  };
}

export function homebrewItem(
  slug: string,
  updatedAt: number,
  patch: Partial<MagicItemEntry> = {},
  packId = HOMEBREW_PACK_ID,
): HomebrewEntry {
  const entry: MagicItemEntry = {
    ...base(packId, 'magic-item', slug, 'Lantern of Gefera'),
    kind: 'wondrous',
    rarity: 'uncommon',
    attunement: { required: true, by: null },
    charges: null,
    weightHundredths: 200,
    isContainer: false,
    contentsWeightless: false,
    variantOf: null,
    effects: [],
    weapon: null,
    armor: null,
    ...patch,
  };
  return { id: entry.id, packId, type: 'magic-item', entry, createdAt: 1, updatedAt };
}

export function testHomebrewPack(id = HOMEBREW_PACK_ID, name = 'Homebrew', updatedAt = 1): HomebrewPack {
  return { id, name, createdAt: 1, updatedAt };
}
