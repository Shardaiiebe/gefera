import { newCharacter, type Build, type Character } from '@/domain/character';
import type { ArmorData, Effect, SubraceReplaces, Value, WeaponData } from '@/domain/effects';
import { newItem, type Item } from '@/domain/inventory';
import { libraryOf, type Library } from '@/domain/library';
import { gearFromEntry, itemFieldsFromEntry } from '@/domain/libraryCopy';
import { parseName } from '@/domain/name';
import {
  CUSTOM_ORIGIN_RULE_ID,
  entryIdPrefix,
  libraryEntriesOf,
  libraryRefOf,
  PACK_FORMAT,
  PACK_FORMAT_VERSION,
  type EntryBase,
  type EntryType,
  type FeatureEntry,
  type ItemEntry,
  type LibraryEntry,
  type LibraryEntryOf,
  type LibraryRef,
  type PackFile,
  type SpellEntry,
  type SubraceEntry,
  type ToolEntry,
} from '@/domain/pack';
import { CLASS_DEFAULTS } from './classDefaults';

// A pack with effects, modelled on a typical cleric and elf, with
// made-up text, and the made-up Tide domain, Dockhand background and Gift of the Deep feat the test-extras pack holds.
export const TEST_PACK_ID = 'test-rules';
export const TEST_FEATS_RULE_ID = `${entryIdPrefix(TEST_PACK_ID, 'rule')}feats`;

export function ref(type: EntryType, slug: string): LibraryRef {
  return { packId: TEST_PACK_ID, entryId: `${entryIdPrefix(TEST_PACK_ID, type)}${slug}` };
}

function base(type: EntryType, slug: string, name: string): EntryBase {
  return {
    id: ref(type, slug).entryId,
    name,
    edition: '2014',
    source: { book: 'Test Book', page: null },
    facts: [],
    text: [{ kind: 'paragraph', lead: null, text: `${name} does what tests need.` }],
    rule: null,
    effects: [],
  };
}

const fixed = (value: number): Value => ({ kind: 'fixed', value });

const shortRestAll = { on: 'shortRest', amount: { kind: 'all' } } as const;
const longRestAll = { on: 'longRest', amount: { kind: 'all' }, onShortRest: null } as const;

export const CHANNEL_DIVINITY: Value = { kind: 'perLevel', values: [0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3] };

interface FeatureSpec {
  owner: FeatureEntry['owner'];
  level?: number;
  parent?: string;
  effects?: Effect[];
  requires?: FeatureEntry['requires'];
}

function feature(slug: string, name: string, spec: FeatureSpec): FeatureEntry {
  return {
    ...base('feature', slug, name),
    owner: spec.owner,
    level: spec.level ?? null,
    parent: spec.parent ?? null,
    requires: spec.requires ?? null,
    effects: spec.effects ?? [],
  };
}

function spell(slug: string, name: string, level: number, classes: string[], school: SpellEntry['school'] = 'evocation'): SpellEntry {
  return {
    ...base('spell', slug, name),
    level,
    school,
    castingTime: '1 action',
    range: '60 feet',
    duration: 'Instantaneous',
    components: { verbal: true, somatic: false, material: null },
    concentration: false,
    ritual: false,
    classes,
  };
}

const weapon = (data: Partial<WeaponData>): WeaponData => ({
  class: 'simple',
  range: 'melee',
  damage: null,
  versatile: null,
  properties: [],
  reach: null,
  bonus: 0,
  base: null,
  ...data,
});

const armor = (data: Partial<ArmorData>): ArmorData => ({
  category: 'light',
  base: 11,
  dexBonus: true,
  maxDex: null,
  strength: null,
  stealthDisadvantage: false,
  bonus: 0,
  ...data,
});

function item(slug: string, name: string, data: Partial<ItemEntry> = {}): ItemEntry {
  return {
    ...base('item', slug, name),
    category: 'gear',
    weightHundredths: 100,
    value: { amount: 1, coin: 'gp' },
    bundle: 1,
    isContainer: false,
    contentsWeightless: false,
    contents: [],
    weapon: null,
    armor: null,
    focus: null,
    ...data,
  };
}

function tool(slug: string, name: string, category: ToolEntry['category'], ability: ToolEntry['ability']): ToolEntry {
  return { ...base('tool', slug, name), category, ability, weightHundredths: 100, value: { amount: 25, coin: 'gp' } };
}

const cleric = { type: 'class', slug: 'cleric' } as const;
const tide = { type: 'subclass', slug: 'tide' } as const;
const elf = { type: 'race', slug: 'elf' } as const;
const highElf = { type: 'subrace', slug: 'high-elf' } as const;
const dockhand = { type: 'background', slug: 'dockhand' } as const;
const giftOfTheDeep = { type: 'feat', slug: 'gift-of-the-deep' } as const;
const sturdy = { type: 'feat', slug: 'sturdy' } as const;
const brawler = { type: 'class', slug: 'brawler' } as const;

function giftOfTheDeepChild(ability: 'wis' | 'con', name: string): FeatureEntry {
  return feature(`gift-of-the-deep-${ability}`, name, {
    owner: giftOfTheDeep,
    parent: 'gift-of-the-deep-ability',
    effects: [
      { kind: 'abilityBonus', ability, bonus: 1 },
      {
        kind: 'spells',
        ability,
        spells: [{ spell: 'web', prepared: 'known', freeCasts: { max: fixed(1), recovery: longRestAll } }],
      },
      {
        kind: 'choose',
        id: 'spell',
        count: fixed(1),
        of: {
          type: 'spell',
          from: { minLevel: 1, maxLevel: 1, school: ['evocation', 'illusion'] },
          prepared: 'known',
          ability,
          freeCasts: { max: fixed(1), recovery: shortRestAll },
        },
      },
    ],
  });
}

export function testRulesPack(): PackFile {
  const clericProgression = CLASS_DEFAULTS.cleric;
  if (clericProgression === undefined) {
    throw new Error('The class defaults have a cleric.');
  }
  return {
    format: PACK_FORMAT,
    formatVersion: PACK_FORMAT_VERSION,
    id: TEST_PACK_ID,
    name: 'Test rules',
    version: 1,
    edition: '2014',
    source: { name: 'Test Book', url: null },
    licence: { name: 'CC-BY-4.0', url: null },
    attribution: 'Made for tests.',
    notices: [],
    optionalRules: [{ id: TEST_FEATS_RULE_ID, name: 'Feats', text: [] }],
    entries: {
      classes: [
        { ...base('class', 'cleric', 'Cleric'), hitDie: 'd8', subclassTitle: 'Divine Domain', progression: structuredClone(clericProgression) },
        {
          ...base('class', 'brawler', 'Brawler'),
          hitDie: 'd12',
          subclassTitle: 'Path',
          progression: {
            saves: ['str', 'con'],
            proficiencies: [
              { kind: 'proficiency', type: 'armor', armor: 'light' },
              { kind: 'proficiency', type: 'weapon', weapon: 'simple' },
              { kind: 'proficiency', type: 'weapon', weapon: 'martial' },
              { kind: 'choose', id: 'skills', count: fixed(2), of: { type: 'skill', from: ['athletics', 'intimidation', 'survival'] } },
            ],
            multiclass: {
              prerequisites: [[{ ability: 'str', min: 13 }]],
              proficiencies: [{ kind: 'proficiency', type: 'weapon', weapon: 'martial' }],
            },
            spellcasting: null,
            subclassLevel: 3,
            asiLevels: [4, 8, 12, 16, 19],
            startingEquipment: {
              fixed: [{ kind: 'item', item: 'dagger', quantity: 2 }],
              choices: [
                {
                  id: 'equipment-1',
                  options: [
                    { kind: 'item', item: 'rapier', quantity: 1 },
                    { kind: 'bundle', items: [{ kind: 'item', item: 'crossbow-light', quantity: 1 }, { kind: 'item', item: 'crossbow-bolt', quantity: 20 }] },
                  ],
                },
                { id: 'equipment-2', options: [{ kind: 'item', item: 'explorers-pack', quantity: 1 }, { kind: 'category', weapon: 'simple', quantity: 1 }] },
              ],
            },
            startingGold: { dice: '2d4', times: 10 },
          },
        },
      ],
      subclasses: [
        {
          ...base('subclass', 'tide', 'Tide'),
          class: 'cleric',
          title: 'Tide Domain',
          spellcasting: null,
          effects: [
            {
              kind: 'spells',
              ability: 'spellcasting',
              spells: [
                { spell: 'entangle', from: 1, prepared: 'always' },
                { spell: 'silent-image', from: 1, prepared: 'always' },
                { spell: 'blur', from: 3, prepared: 'always' },
                { spell: 'darkvision', from: 3, prepared: 'always' },
                { spell: 'water-breathing', from: 5, prepared: 'always' },
                { spell: 'gaseous-form', from: 5, prepared: 'always' },
              ],
            },
          ],
        },
      ],
      races: [
        {
          ...base('race', 'elf', 'Elf'),
          size: 'medium',
          effects: [
            { kind: 'abilityBonus', ability: 'dex', bonus: 2 },
            { kind: 'speed', mode: 'walk', set: 30 },
            { kind: 'sense', sense: 'darkvision', range: 60 },
            { kind: 'proficiency', type: 'language', language: 'common' },
            { kind: 'proficiency', type: 'language', language: 'elvish' },
          ],
        },
        {
          ...base('race', 'wanderer', 'Wanderer'),
          size: 'medium',
          effects: [
            { kind: 'choose', id: 'scores', count: fixed(2), of: { type: 'ability', from: 'any', bonus: 1, distinct: true } },
            { kind: 'speed', mode: 'walk', set: 25 },
            { kind: 'resistance', damage: 'poison' },
          ],
        },
      ],
      subraces: [
        {
          ...base('subrace', 'high-elf', 'High Elf'),
          parent: { type: 'race', slug: 'elf' },
          size: null,
          effects: [{ kind: 'abilityBonus', ability: 'int', bonus: 1 }],
        },
      ],
      backgrounds: [
        {
          ...base('background', 'dockhand', 'Dockhand'),
          startingEquipment: [
            { name: 'Rope', item: 'rope', quantity: 1 },
            { name: 'Tarred gloves', item: null, quantity: 1 },
            { name: 'Belt pouch', item: 'pouch', quantity: 1 },
          ],
          startingCoins: { cp: 0, sp: 0, ep: 0, gp: 10, pp: 0 },
          effects: [
            { kind: 'proficiency', type: 'skill', skill: 'athletics' },
            { kind: 'proficiency', type: 'skill', skill: 'sleight-of-hand' },
            { kind: 'proficiency', type: 'tool', tool: 'navigators-tools' },
            { kind: 'choose', id: 'gaming-set', count: fixed(1), of: { type: 'tool', from: { category: 'gaming' } } },
            { kind: 'feature', feature: 'dockhand-harbour-friends' },
          ],
        },
      ],
      feats: [
        {
          ...base('feat', 'gift-of-the-deep', 'Gift of the Deep'),
          prerequisite: null,
          requires: null,
          rule: TEST_FEATS_RULE_ID,
        },
        {
          ...base('feat', 'sturdy', 'Sturdy'),
          prerequisite: null,
          requires: null,
          rule: TEST_FEATS_RULE_ID,
          effects: [{ kind: 'choose', id: 'option', count: fixed(1), of: { type: 'feature', from: ['sturdy-str', 'sturdy-con'] } }],
        },
        {
          ...base('feat', 'rope-climber', 'Rope Climber'),
          prerequisite: null,
          requires: null,
          rule: TEST_FEATS_RULE_ID,
          effects: [{ kind: 'bonus', to: 'skill', ability: 'str', value: fixed(1), when: 'notProficient' }],
        },
        {
          ...base('feat', 'keen-eyes', 'Keen Eyes'),
          prerequisite: null,
          requires: null,
          rule: TEST_FEATS_RULE_ID,
          effects: [{ kind: 'bonus', to: 'skill', skill: 'perception', value: fixed(2) }],
        },
        {
          ...base('feat', 'padded-stride', 'Padded Stride'),
          prerequisite: null,
          requires: null,
          rule: TEST_FEATS_RULE_ID,
          effects: [{ kind: 'quietArmor', category: 'medium' }],
        },
      ],
      features: [
        feature('spellcasting', 'Spellcasting', { owner: cleric, level: 1 }),
        feature('channel-divinity', 'Channel Divinity', {
          owner: cleric,
          level: 2,
          effects: [{ kind: 'resource', id: 'channel-divinity', name: 'Channel Divinity', max: CHANNEL_DIVINITY, recovery: shortRestAll }],
        }),
        feature('turn-undead', 'Channel Divinity: Turn Undead', {
          owner: cleric,
          level: 2,
          effects: [{ kind: 'action', type: 'action', uses: 'channel-divinity#channel-divinity' }],
        }),
        feature('destroy-undead', 'Destroy Undead', {
          owner: cleric,
          level: 5,
          effects: [{ kind: 'note', label: 'Destroy Undead CR', perLevel: ['1/2', '1/2', '1/2', '1', '1', '1', '2', '2', '2', '3', '3', '3', '4'] }],
        }),
        feature('tide-salt-ward', 'Salt Ward', {
          owner: tide,
          level: 1,
          effects: [{ kind: 'action', type: 'action' }],
        }),
        feature('tide-channel-divinity-riptide', 'Channel Divinity: Riptide', {
          owner: tide,
          level: 2,
          effects: [
            { kind: 'action', type: 'action', uses: 'channel-divinity#channel-divinity' },
            { kind: 'action', type: 'bonus', name: 'Steer the current' },
          ],
        }),
        feature('keen-senses', 'Keen Senses', { owner: elf, effects: [{ kind: 'proficiency', type: 'skill', skill: 'perception' }] }),
        feature('fey-ancestry', 'Fey Ancestry', { owner: elf }),
        feature('elf-weapon-training', 'Elf Weapon Training', {
          owner: highElf,
          effects: ['longsword', 'shortsword', 'shortbow', 'longbow'].map((slug): Effect => ({ kind: 'proficiency', type: 'weapon', weapon: slug })),
        }),
        feature('high-elf-cantrip', 'Cantrip', {
          owner: highElf,
          effects: [
            { kind: 'choose', id: 'cantrip', count: fixed(1), of: { type: 'spell', from: { list: 'wizard', maxLevel: 0 }, prepared: 'known', ability: 'int' } },
          ],
        }),
        feature('extra-language', 'Extra Language', {
          owner: highElf,
          effects: [{ kind: 'choose', id: 'language', count: fixed(1), of: { type: 'language', from: 'any' } }],
        }),
        feature('dockhand-harbour-friends', 'Harbour Friends', { owner: dockhand }),
        feature('gift-of-the-deep-ability', 'Gift of the Deep', {
          owner: giftOfTheDeep,
          effects: [{ kind: 'choose', id: 'ability', count: fixed(1), of: { type: 'feature', from: 'children' } }],
        }),
        giftOfTheDeepChild('wis', 'Wisdom'),
        giftOfTheDeepChild('con', 'Constitution'),
        feature('sturdy-str', 'Sturdy: Strength', {
          owner: sturdy,
          effects: [
            { kind: 'abilityBonus', ability: 'str', bonus: 1 },
            { kind: 'bonus', to: 'save', value: fixed(1), ability: 'str' },
          ],
        }),
        feature('sturdy-con', 'Sturdy: Constitution', {
          owner: sturdy,
          effects: [
            { kind: 'abilityBonus', ability: 'con', bonus: 1 },
            { kind: 'bonus', to: 'save', value: fixed(1), ability: 'con' },
          ],
        }),
        feature('rage', 'Rage', {
          owner: { type: 'class', slug: 'brawler' },
          level: 1,
          effects: [
            { kind: 'resource', id: 'rage', name: 'Rage', max: { kind: 'perLevel', values: [2, 2, 3, 3, 3, 4] }, recovery: longRestAll },
            { kind: 'state', id: 'raging', name: 'Raging' },
            { kind: 'action', type: 'bonus', uses: '#rage', starts: '#raging' },
            { kind: 'bonus', to: 'damage', value: fixed(2), weapon: 'strengthMelee', state: '#raging', when: 'noHeavyArmor' },
            { kind: 'resistance', damage: 'bludgeoning', state: '#raging', when: 'noHeavyArmor' },
            { kind: 'resistance', damage: 'piercing', state: '#raging', when: 'noHeavyArmor' },
            { kind: 'resistance', damage: 'slashing', state: '#raging', when: 'noHeavyArmor' },
            { kind: 'note', label: 'Rage damage', perLevel: ['+2', '+2', '+2', '+2', '+2', '+2', '+2', '+2', '+3'] },
          ],
        }),
        feature('unarmoured-defence', 'Unarmoured Defence', {
          owner: { type: 'class', slug: 'brawler' },
          level: 1,
          effects: [
            { kind: 'armorClass', base: 10, add: ['dex', 'con'], shield: true, when: 'noArmor' },
            { kind: 'speed', mode: 'walk', bonus: fixed(10), when: 'noHeavyArmor', from: 5 },
          ],
        }),
        feature('expertise', 'Expertise', {
          owner: { type: 'class', slug: 'brawler' },
          level: 1,
          effects: [{ kind: 'choose', id: 'expertise', count: fixed(1), of: { type: 'expertise', from: 'proficient' } }],
        }),
        feature('fighting-style', 'Fighting Style', {
          owner: { type: 'class', slug: 'brawler' },
          level: 2,
          effects: [{ kind: 'choose', id: 'style', count: fixed(1), of: { type: 'feature', from: 'children' } }],
        }),
        feature('style-defence', 'Defence', {
          owner: { type: 'class', slug: 'brawler' },
          level: 2,
          parent: 'fighting-style',
          effects: [{ kind: 'bonus', to: 'ac', value: fixed(1), when: 'armor' }],
        }),
        feature('style-archery', 'Archery', {
          owner: { type: 'class', slug: 'brawler' },
          level: 2,
          parent: 'fighting-style',
          effects: [{ kind: 'bonus', to: 'attack', value: fixed(2), weapon: 'ranged' }],
        }),
        feature('style-brutal', 'Brutal', {
          owner: { type: 'class', slug: 'brawler' },
          level: 6,
          parent: 'fighting-style',
          requires: { level: 6, abilities: [{ ability: 'str', min: 13 }] },
        }),
        feature('additional-style', 'Additional Fighting Style', {
          owner: brawler,
          level: 6,
          effects: [{ kind: 'choose', id: 'style', count: fixed(1), of: { type: 'feature', from: ['style-defence', 'style-archery', 'style-brutal'] } }],
        }),
        feature('expertise-2', 'Expertise', {
          owner: brawler,
          level: 6,
          effects: [{ kind: 'choose', id: 'expertise', count: fixed(1), of: { type: 'expertise', from: 'proficient' } }],
        }),
      ],
      spells: [
        spell('guidance', 'Guidance', 0, ['cleric']),
        spell('spare-the-dying', 'Spare the Dying', 0, ['cleric']),
        spell('thaumaturgy', 'Thaumaturgy', 0, ['cleric']),
        spell('brine-spark', 'Brine Spark', 0, ['cleric', 'wizard'], 'conjuration'),
        spell('mage-hand', 'Mage Hand', 0, ['wizard'], 'conjuration'),
        spell('charm-person', 'Charm Person', 1, ['wizard'], 'enchantment'),
        spell('disguise-self', 'Disguise Self', 1, ['wizard'], 'illusion'),
        spell('entangle', 'Entangle', 1, ['druid'], 'conjuration'),
        spell('silent-image', 'Silent Image', 1, ['wizard'], 'illusion'),
        spell('guiding-bolt', 'Guiding Bolt', 1, ['cleric']),
        spell('inflict-wounds', 'Inflict Wounds', 1, ['cleric'], 'necromancy'),
        spell('bless', 'Bless', 1, ['cleric'], 'enchantment'),
        spell('mirror-image', 'Mirror Image', 2, ['wizard'], 'illusion'),
        spell('pass-without-trace', 'Pass without Trace', 2, ['druid'], 'abjuration'),
        spell('invisibility', 'Invisibility', 2, ['wizard'], 'illusion'),
        spell('blur', 'Blur', 2, ['wizard'], 'illusion'),
        spell('darkvision', 'Darkvision', 2, ['wizard'], 'transmutation'),
        spell('web', 'Web', 2, ['wizard'], 'conjuration'),
        spell('blink', 'Blink', 3, ['wizard'], 'transmutation'),
        spell('water-breathing', 'Water Breathing', 3, ['wizard'], 'transmutation'),
        spell('gaseous-form', 'Gaseous Form', 3, ['wizard'], 'transmutation'),
      ],
      items: [
        item('rapier', 'Rapier', { category: 'weapon', weapon: weapon({ class: 'martial', damage: { dice: '1d8', type: 'piercing' }, properties: ['finesse'] }) }),
        item('shortsword', 'Shortsword', { category: 'weapon', weapon: weapon({ class: 'martial', damage: { dice: '1d6', type: 'piercing' }, properties: ['finesse', 'light'] }) }),
        item('longsword', 'Longsword', { category: 'weapon', weapon: weapon({ class: 'martial', damage: { dice: '1d8', type: 'slashing' }, versatile: '1d10', properties: ['versatile'] }) }),
        item('shortbow', 'Shortbow', { category: 'weapon', weapon: weapon({ range: 'ranged', damage: { dice: '1d6', type: 'piercing' }, properties: ['ammunition', 'two-handed'], reach: { normal: 80, long: 320 } }) }),
        item('longbow', 'Longbow', { category: 'weapon', weapon: weapon({ class: 'martial', range: 'ranged', damage: { dice: '1d8', type: 'piercing' }, properties: ['ammunition', 'heavy', 'two-handed'], reach: { normal: 150, long: 600 } }) }),
        item('crossbow-light', 'Crossbow, light', {
          category: 'weapon',
          weapon: weapon({ range: 'ranged', damage: { dice: '1d8', type: 'piercing' }, properties: ['ammunition', 'loading', 'two-handed'], reach: { normal: 80, long: 320 } }),
        }),
        item('dagger', 'Dagger', { category: 'weapon', weapon: weapon({ damage: { dice: '1d4', type: 'piercing' }, properties: ['finesse', 'light', 'thrown'], reach: { normal: 20, long: 60 } }) }),
        item('crossbow-bolt', 'Crossbow bolts', { category: 'ammunition', bundle: 20, weightHundredths: 150 }),
        item('leather-armor', 'Leather armor', { category: 'armor', armor: armor({}) }),
        item('scale-mail', 'Scale mail', { category: 'armor', armor: armor({ category: 'medium', base: 14, maxDex: 2, stealthDisadvantage: true }) }),
        item('half-plate', 'Half plate', { category: 'armor', armor: armor({ category: 'medium', base: 15, maxDex: 2, stealthDisadvantage: true }) }),
        item('plate', 'Plate', { category: 'armor', armor: armor({ category: 'heavy', base: 18, dexBonus: false, maxDex: 0, strength: 15, stealthDisadvantage: true }) }),
        item('shield', 'Shield', { category: 'armor', armor: armor({ category: 'shield', base: 2, dexBonus: false, maxDex: 0 }) }),
        item('crowbar', 'Crowbar'),
        item('pouch', 'Pouch'),
        item('rope', 'Rope', { weightHundredths: 1000 }),
        item('explorers-pack', "Explorer's pack", { category: 'pack', isContainer: true, contents: [{ item: 'rope', quantity: 1 }, { item: 'torch', quantity: 10 }] }),
      ],
      magicItems: [
        {
          ...base('magic-item', 'ring-of-protection', 'Ring of Protection'),
          kind: 'ring',
          rarity: 'rare',
          attunement: { required: true, by: null },
          charges: null,
          weightHundredths: null,
          isContainer: false,
          contentsWeightless: false,
          variantOf: null,
          weapon: null,
          armor: null,
          effects: [
            { kind: 'bonus', to: 'ac', value: fixed(1) },
            { kind: 'bonus', to: 'save', value: fixed(1) },
          ],
        },
        {
          ...base('magic-item', 'wand-of-sparks', 'Wand of Sparks'),
          kind: 'wand',
          rarity: 'uncommon',
          attunement: { required: false, by: null },
          charges: { max: 7, recovery: { on: 'dawn', amount: { kind: 'entered' } } },
          weightHundredths: null,
          isContainer: false,
          contentsWeightless: false,
          variantOf: null,
          weapon: null,
          armor: null,
          effects: [],
        },
        {
          ...base('magic-item', 'blinking-cloak', 'Blinking cloak'),
          kind: 'wondrous',
          rarity: 'uncommon',
          attunement: { required: false, by: null },
          charges: null,
          weightHundredths: null,
          isContainer: false,
          contentsWeightless: false,
          variantOf: null,
          weapon: null,
          armor: null,
          effects: [{ kind: 'resource', id: 'daily', name: 'Blink', max: fixed(2), recovery: longRestAll }],
        },
        {
          ...base('magic-item', 'gauntlets-of-ogre-power', 'Gauntlets of Ogre Power'),
          kind: 'wondrous',
          rarity: 'uncommon',
          attunement: { required: true, by: null },
          charges: null,
          weightHundredths: null,
          isContainer: false,
          contentsWeightless: false,
          variantOf: null,
          weapon: null,
          armor: null,
          effects: [{ kind: 'abilityMinimum', ability: 'str', value: 19 }],
        },
        {
          ...base('magic-item', 'tome-of-vigour', 'Tome of Vigour'),
          kind: 'wondrous',
          rarity: 'very-rare',
          attunement: { required: false, by: null },
          charges: null,
          weightHundredths: null,
          isContainer: false,
          contentsWeightless: false,
          variantOf: null,
          weapon: null,
          armor: null,
          effects: [{ kind: 'abilityBonus', ability: 'con', bonus: 2, max: 24 }],
        },
        {
          ...base('magic-item', 'gleaming-leather', 'Gleaming leather'),
          kind: 'armor',
          rarity: 'rare',
          attunement: { required: false, by: null },
          charges: null,
          weightHundredths: 1000,
          isContainer: false,
          contentsWeightless: false,
          variantOf: null,
          weapon: null,
          armor: armor({}),
          effects: [{ kind: 'bonus', to: 'ac', value: fixed(1), weapon: 'thisItem' }],
        },
        {
          ...base('magic-item', 'spark-dagger', 'Spark dagger'),
          kind: 'weapon',
          rarity: 'rare',
          attunement: { required: false, by: null },
          charges: null,
          weightHundredths: 100,
          isContainer: false,
          contentsWeightless: false,
          variantOf: null,
          weapon: weapon({ damage: { dice: '1d4', type: 'piercing' }, properties: ['finesse', 'light'], base: 'dagger' }),
          armor: null,
          effects: [{ kind: 'bonus', to: 'attack', value: fixed(1), weapon: 'thisItem' }],
        },
        {
          ...base('magic-item', 'searing-dagger', 'Searing dagger'),
          kind: 'weapon',
          rarity: 'rare',
          attunement: { required: false, by: null },
          charges: null,
          weightHundredths: 100,
          isContainer: false,
          contentsWeightless: false,
          variantOf: null,
          weapon: weapon({ damage: { dice: '1d4', type: 'piercing' }, properties: ['finesse', 'light'], base: 'dagger' }),
          armor: null,
          effects: [{ kind: 'bonus', to: 'damage', value: fixed(2), weapon: 'thisItem' }],
        },
      ],
      tools: [
        tool('thieves-tools', "Thieves' tools", 'other', 'dex'),
        tool('navigators-tools', "Navigator's tools", 'other', 'wis'),
        tool('disguise-kit', 'Disguise kit', 'other', 'cha'),
        tool('playing-card-set', 'Playing card set', 'gaming', null),
        tool('dice-set', 'Dice set', 'gaming', null),
      ],
      languages: [
        { ...base('language', 'common', 'Common'), kind: 'standard', script: 'Common', speakers: 'Humans' },
        { ...base('language', 'elvish', 'Elvish'), kind: 'standard', script: 'Elvish', speakers: 'Elves' },
        { ...base('language', 'celestial', 'Celestial'), kind: 'exotic', script: 'Celestial', speakers: 'Celestials' },
      ],
      creatures: [],
      references: [],
    },
  };
}

export function testLibrary(optionalRules: readonly string[] = [TEST_FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]): Library {
  return libraryOf(libraryEntriesOf(testRulesPack()), optionalRules);
}

export const TEST_ORIGIN_RULE_ID = `${entryIdPrefix(TEST_PACK_ID, 'rule')}open-origins`;

// A made-up race under a pack rule whose Feat trait grants a feat of the player's choice.
export function hearthbornEntries(): LibraryEntry[] {
  const owner = { type: 'race', slug: 'hearthborn' } as const;
  const one = fixed(1);
  const race = {
    ...base('race', 'hearthborn', 'Hearthborn'),
    rule: TEST_ORIGIN_RULE_ID,
    size: null,
    effects: [
      { kind: 'choose', id: 'ability', count: one, of: { type: 'ability', from: 'any', bonus: 1, distinct: false } },
      { kind: 'choose', id: 'size', count: one, of: { type: 'size', from: ['small', 'medium'] } },
      { kind: 'speed', mode: 'walk', set: 25 },
      { kind: 'proficiency', type: 'language', language: 'common' },
      { kind: 'choose', id: 'languages', count: one, of: { type: 'language', from: 'any' } },
    ],
  } satisfies LibraryEntryOf<'race'>['entry'];
  const featTrait = {
    ...feature('hearthborn-feat', 'Feat', { owner, effects: [{ kind: 'choose', id: 'feat', count: one, of: { type: 'feat', from: 'any' } }] }),
    rule: TEST_ORIGIN_RULE_ID,
  };
  return [
    { id: race.id, packId: TEST_PACK_ID, type: 'race', entry: race },
    { id: featTrait.id, packId: TEST_PACK_ID, type: 'feature', entry: featTrait },
  ];
}

// A made-up subrace under the high elf, with a trait of its own, that replaces the ability bonuses, the elf's Trance
// and the high elf's Extra Language.
export function mistvaleElfEntries(replaces: SubraceReplaces = { effects: ['abilityBonus'], features: ['Trance', 'high-elf-extra-language'] }): LibraryEntry[] {
  const subrace: SubraceEntry = {
    ...base('subrace', 'mistvale-elf', 'Mistvale Elf'),
    parent: { type: 'subrace', slug: 'high-elf' },
    size: 'small',
    effects: [
      { kind: 'abilityBonus', ability: 'cha', bonus: 1 },
      { kind: 'resistance', damage: 'cold' },
    ],
    replaces,
  };
  const trait = feature('mistvale-elf-veil-walk', 'Veil Walk', { owner: { type: 'subrace', slug: 'mistvale-elf' } });
  return [
    { id: subrace.id, packId: TEST_PACK_ID, type: 'subrace', entry: subrace },
    { id: trait.id, packId: TEST_PACK_ID, type: 'feature', entry: trait },
  ];
}

export function testName(input: string) {
  const parsed = parseName(input);
  if (!parsed.ok) {
    throw new Error(`Invalid test name: ${input}`);
  }
  return parsed.name;
}

// An item copied from the test pack onto a character, equipped when asked.
export function testItem(library: Library, slug: string, characterId: string, equipped = false, patch: Partial<Item> = {}): Item {
  const entry = library.bySlug('item', slug) ?? library.bySlug('magic-item', slug);
  if (entry === undefined) {
    throw new Error(`No test item ${slug}.`);
  }
  const typed = entry as LibraryEntryOf<'item' | 'magic-item'>;
  return {
    ...newItem({
      id: `item-${slug}`,
      campaignId: 'k1',
      holder: { kind: 'character', id: characterId },
      fields: itemFieldsFromEntry(typed),
      libraryRef: libraryRefOf(typed),
      gear: gearFromEntry(typed),
      now: 1,
    }),
    equipped,
    ...patch,
  };
}

export const VEYLAN_SCORES = { str: 8, dex: 14, con: 13, int: 10, wis: 15, cha: 12 } as const;

// Veylan at level 4 with the feat, his entries looked up by `refOf`. The test pack's high elf names its Extra Language
// feature and choice apart from the SRD's.
function veylanBuildOf(refOf: (type: EntryType, slug: string) => LibraryRef, extraLanguage: { slug: string; choice: string }): Build {
  const idOf = (type: EntryType, slug: string) => refOf(type, slug).entryId;
  return {
    race: { race: refOf('race', 'elf'), subrace: refOf('subrace', 'high-elf'), label: 'Shore elf' },
    background: refOf('background', 'dockhand'),
    classes: [
      {
        class: refOf('class', 'cleric'),
        subclass: refOf('subclass', 'tide'),
        levels: [
          { characterLevel: 1, hitPoints: { kind: 'max' }, improvement: null },
          { characterLevel: 2, hitPoints: { kind: 'average' }, improvement: null },
          { characterLevel: 3, hitPoints: { kind: 'average' }, improvement: null },
          { characterLevel: 4, hitPoints: { kind: 'average' }, improvement: { kind: 'feat', feat: refOf('feat', 'gift-of-the-deep') } },
        ],
        spellsKnown: ['guidance', 'spare-the-dying', 'thaumaturgy', 'brine-spark'],
      },
    ],
    baseScores: { ...VEYLAN_SCORES },
    abilityMethod: 'standardArray',
    pointBuyBudget: 27,
    abilityBonusTargets: { [`${idOf('subrace', 'high-elf')}#0`]: 'wis' },
    picks: {
      [`${idOf('feature', 'high-elf-cantrip')}#cantrip`]: ['mage-hand'],
      [`${idOf('feature', extraLanguage.slug)}#${extraLanguage.choice}`]: ['celestial'],
      [`${idOf('background', 'dockhand')}#gaming-set`]: ['playing-card-set'],
      [`${idOf('feature', 'gift-of-the-deep-ability')}#ability`]: ['gift-of-the-deep-wis'],
      [`${idOf('feature', 'gift-of-the-deep-wis')}#spell`]: ['guiding-bolt'],
    },
    equipmentChoices: {},
    startingGold: null,
    removed: ['weapon:longsword', 'weapon:shortbow'],
  };
}

export function veylanBuild(): Build {
  return veylanBuildOf(ref, { slug: 'extra-language', choice: 'language' });
}

// The same build on the SRD and the test-extras pack (`coreRules`).
export function veylanCoreBuild(library: Library): Build {
  return veylanBuildOf(
    (type, slug) => {
      const entry = library.bySlug(type, slug);
      if (entry === undefined) {
        throw new Error(`No ${type} ${slug} in the library.`);
      }
      return libraryRefOf(entry);
    },
    { slug: 'high-elf-extra-language', choice: 'languages' },
  );
}

export function veylan(): Character {
  return {
    ...newCharacter({ id: 'veylan', campaignId: 'k1', name: testName('Veylan Ostré'), now: 1 }),
    build: veylanBuild(),
    xp: 2700,
    proficiencies: {
      tools: [{ name: 'Disguise kit', proficiency: 'proficient', ability: 'cha' }],
      languages: [],
      armor: [],
      weapons: ['Rapier'],
    },
  };
}

export function veylanItems(library: Library): Item[] {
  return [
    testItem(library, 'leather-armor', 'veylan', true),
    testItem(library, 'rapier', 'veylan', true),
    testItem(library, 'shortsword', 'veylan', true),
    testItem(library, 'crossbow-light', 'veylan', true),
    testItem(library, 'dagger', 'veylan', true),
    testItem(library, 'crossbow-bolt', 'veylan'),
  ];
}
