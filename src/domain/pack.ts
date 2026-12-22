import type { Ability } from '@/rules/abilities';
import type { Condition } from '@/rules/conditions';
import type { Coins } from './coins';
import type { CreatureData, Summons } from './creature';
import type {
  ArmorData,
  ClassProgression,
  Effect,
  Requirement,
  Size,
  Spellcasting,
  SubraceReplaces,
  WeaponData,
} from './effects';
import type { ItemValue } from './inventory';
import type { HitDie, Recovery } from './play';

export const PACK_FORMAT = 'gefera-pack';
export const PACK_FORMAT_VERSION = 4;

export const SRD_PACK_ID = 'srd-5.1';
export const PHB_PACK_ID = 'phb-2014';
// Book packs imported on the device, like any other pack.
export const BOOK_PACK_IDS: readonly string[] = [PHB_PACK_ID, 'tashas', 'xanathars'];
export const CORE_PACK_IDS: readonly string[] = [SRD_PACK_ID];
export const FEATS_RULE_ID = 'srd-5.1:rule:feats';
// The optional rules the core packs declare, so other packs can tie entries to them. A test holds it to the files.
export const CORE_RULE_IDS: readonly string[] = [FEATS_RULE_ID];
export const CUSTOM_ORIGIN_RULE_ID = 'tashas:rule:customizing-your-origin';
export const HOMEBREW_PACK_ID = 'homebrew';
export const HOMEBREW_PACK_NAME = 'Homebrew';
export const HOMEBREW_PACKS_MAX = 100;

export const EDITIONS = ['2014', '2024'] as const;

export type Edition = (typeof EDITIONS)[number];

export const HOMEBREW_EDITION: Edition = '2014';

export const ENTRY_TYPES = [
  'class',
  'subclass',
  'race',
  'subrace',
  'background',
  'feat',
  'feature',
  'spell',
  'item',
  'magic-item',
  'tool',
  'language',
  'creature',
  'reference',
] as const;

export type EntryType = (typeof ENTRY_TYPES)[number];

// The types pack format 1 had.
export type EntryTypeV1 = Exclude<EntryType, 'creature'>;

export const PACK_ID_PATTERN = /^[a-z0-9][a-z0-9.-]{0,59}$/;
export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,99}$/;

export const PACK_LIMITS = {
  nameMaxLength: 100,
  shortTextMaxLength: 200,
  textMaxLength: 200,
  materialMaxLength: 500,
  urlMaxLength: 500,
  attributionMaxLength: 4_000,
  noticesMax: 20,
  noticeMaxLength: 4_000,
  optionalRulesMax: 50,
  factsMax: 12,
  factLabelMaxLength: 40,
  factValueMaxLength: 500,
  blocksMax: 100,
  leadMaxLength: 200,
  paragraphMaxLength: 4_000,
  listItemsMax: 50,
  listItemMaxLength: 1_000,
  tableColumnsMax: 8,
  tableRowsMax: 100,
  tableCellMaxLength: 1_000,
  entryTextMax: 20_000,
  entriesMax: 10_000,
  referencesMax: 50,
  effectsMax: 30,
  choiceOptionsMax: 60,
  spellsPerEffectMax: 20,
  spellListMax: 200,
  equipmentOptionsMax: 20,
  creatureTermsMax: 4,
  creatureTraitsMax: 30,
  creatureAttacksMax: 20,
  creatureActionsMax: 20,
  creatureDamagePartsMax: 3,
  creatureDamageTraitsMax: 20,
  creatureRulesMax: 10,
  fileMaxBytes: 20_000_000,
} as const;

export type TextBlock =
  | { kind: 'paragraph'; lead: string | null; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'table'; caption: string | null; header: string[]; rows: string[][] };

export interface Fact {
  label: string;
  value: string;
}

export interface EntrySource {
  book: string;
  page: number | null;
}

export interface EntryBaseV1 {
  id: string;
  name: string;
  edition: Edition;
  source: EntrySource;
  facts: Fact[];
  text: TextBlock[];
  rule: string | null;
}

export const SPELL_SCHOOLS = [
  'abjuration',
  'conjuration',
  'divination',
  'enchantment',
  'evocation',
  'illusion',
  'necromancy',
  'transmutation',
] as const;

export type SpellSchool = (typeof SPELL_SCHOOLS)[number];

export interface SpellEntryV1 extends EntryBaseV1 {
  level: number;
  school: (typeof SPELL_SCHOOLS)[number];
  castingTime: string;
  range: string;
  duration: string;
  components: { verbal: boolean; somatic: boolean; material: string | null };
  concentration: boolean;
  ritual: boolean;
  classes: string[];
}

export const ITEM_CATEGORIES = [
  'weapon',
  'armor',
  'gear',
  'ammunition',
  'focus',
  'pack',
  'kit',
  'mount',
  'vehicle',
  'tack',
] as const;

export const FOCUS_KINDS = ['holy-symbol', 'arcane-focus', 'druidic-focus'] as const;

export type FocusKind = (typeof FOCUS_KINDS)[number];

// Weight and value are for the whole bundle as the book lists it (Arrows (20): 1 gp, 1 lb).
export interface ItemEntryV1 extends EntryBaseV1 {
  category: (typeof ITEM_CATEGORIES)[number];
  weightHundredths: number | null;
  value: ItemValue | null;
  bundle: number;
  isContainer: boolean;
  contentsWeightless: boolean;
  contents: { item: string; quantity: number }[];
}

export const MAGIC_ITEM_KINDS = ['armor', 'potion', 'ring', 'rod', 'scroll', 'staff', 'wand', 'weapon', 'wondrous'] as const;

export const RARITIES = ['common', 'uncommon', 'rare', 'very-rare', 'legendary', 'artifact', 'varies'] as const;

export interface MagicItemEntryV1 extends EntryBaseV1 {
  kind: (typeof MAGIC_ITEM_KINDS)[number];
  rarity: (typeof RARITIES)[number];
  attunement: { required: boolean; by: string | null };
  charges: { max: number; recovery: Recovery } | null;
  weightHundredths: number | null;
  isContainer: boolean;
  contentsWeightless: boolean;
  variantOf: string | null;
}

export const TOOL_CATEGORIES = ['artisan', 'gaming', 'instrument', 'other'] as const;

export type ToolCategory = (typeof TOOL_CATEGORIES)[number];

export interface ToolEntryV1 extends EntryBaseV1 {
  category: ToolCategory;
  ability: Ability | null;
  weightHundredths: number | null;
  value: ItemValue | null;
}

export const LANGUAGE_KINDS = ['standard', 'exotic'] as const;

export interface LanguageEntryV1 extends EntryBaseV1 {
  kind: (typeof LANGUAGE_KINDS)[number];
  script: string | null;
  speakers: string;
}

export interface ClassEntryV1 extends EntryBaseV1 {
  hitDie: HitDie;
  subclassTitle: string;
}

export interface SubclassEntryV1 extends EntryBaseV1 {
  class: string;
  title: string;
}

export type RaceEntryV1 = EntryBaseV1;

export const SUBRACE_PARENT_TYPES = ['race', 'subrace'] as const;

export interface SubraceEntryV1 extends EntryBaseV1 {
  parent: { type: (typeof SUBRACE_PARENT_TYPES)[number]; slug: string };
}

export interface BackgroundEntryV1 extends EntryBaseV1 {
  startingEquipment: { name: string; item: string | null; quantity: number }[];
  startingCoins: Coins;
}

export interface FeatEntryV1 extends EntryBaseV1 {
  prerequisite: string | null;
}

export const FEATURE_OWNER_TYPES = ['class', 'subclass', 'race', 'subrace', 'background', 'feat'] as const;

export interface FeatureEntryV1 extends EntryBaseV1 {
  owner: { type: (typeof FEATURE_OWNER_TYPES)[number]; slug: string };
  level: number | null;
  parent: string | null;
}

export interface ReferenceEntryV1 extends EntryBaseV1 {
  about: { type: EntryType; slug: string } | null;
}

// Format 2 adds effects to every entry and structured rules data to some.
interface WithEffects {
  effects: Effect[];
}

export interface EntryBase extends EntryBaseV1, WithEffects {}

// `weapon`: the spell rides on the caster's weapon attack (the smites).
export const SPELL_ATTACKS = ['melee', 'ranged', 'weapon'] as const;
// What a successful save leaves: half the damage, or nothing of the spell.
export const SPELL_SAVE_SUCCESS = ['half', 'none'] as const;
// What a spell makes several of, each attacking or dealing its damage on its own.
export const SPELL_COUNT_NOUNS = ['beam', 'dart', 'ray'] as const;
// Hit points regained, temporary hit points, or a raised hit point maximum (aid).
export const SPELL_HEAL_KINDS = ['hitPoints', 'temporary', 'maximum'] as const;

export type SpellAttack = (typeof SPELL_ATTACKS)[number];

// "3d6", "20", "3d4 + 3", "100" (heal at 9th): dice or a flat number, and a flat number added. "0" is the modifier
// alone, on a table that adds it (green-flame blade's leaping fire at 1st level).
export const SPELL_DICE_PATTERN = /^(([1-9]\d?d(4|6|8|10|12|20|100)|[1-9]\d{0,2})( \+ [1-9]\d{0,2})?|0)$/;

// One damage type of a spell, by character level for a cantrip and by slot level otherwise: the highest level at or
// below the one cast at counts, and a cantrip's roll can start above 1st (booming blade's thunder on a hit).
// `plusModifier`: the spellcasting ability modifier is added (spiritual weapon). `save`: on a spell with an attack and
// a save, this roll is the save's, the others the attack's. `instead`: on a weapon hit, in place of the weapon's damage
// (lightning arrow). `another`: dealt to a second creature (green-flame blade's leaping fire).
export interface SpellDamageRoll {
  type: string;
  atCharacterLevel?: Record<number, string>;
  atSlotLevel?: Record<number, string>;
  plusModifier?: true;
  save?: true;
  instead?: true;
  another?: true;
}

export interface SpellDamage {
  rolls: SpellDamageRoll[];
}

export interface SpellSave {
  ability: Ability;
  success?: (typeof SPELL_SAVE_SUCCESS)[number];
}

// How many beams, darts or rays, by character level for a cantrip and by slot level otherwise; the damage is each one's.
export interface SpellCount {
  noun: (typeof SPELL_COUNT_NOUNS)[number];
  atCharacterLevel?: Record<number, number>;
  atSlotLevel?: Record<number, number>;
}

export interface SpellHeal {
  kind: (typeof SPELL_HEAL_KINDS)[number];
  atSlotLevel: Record<number, string>;
  plusModifier?: true;
}

// What a spell does at a glance: a spell attack or one on a weapon, a saving throw, damage, how many, the conditions
// it causes and healing. Each is only there when the spell text gives it.
export interface SpellEntry extends SpellEntryV1, WithEffects {
  attack?: SpellAttack;
  save?: SpellSave;
  damage?: SpellDamage;
  count?: SpellCount;
  conditions?: Condition[];
  heal?: SpellHeal;
  // What the spell brings up as a companion (Find Familiar).
  summons?: Summons;
}

export interface ItemEntry extends ItemEntryV1, WithEffects {
  weapon: WeaponData | null;
  armor: ArmorData | null;
  focus: FocusKind | null;
}

export interface MagicItemEntry extends MagicItemEntryV1, WithEffects {
  weapon: WeaponData | null;
  armor: ArmorData | null;
}

export interface ToolEntry extends ToolEntryV1, WithEffects {}

export interface LanguageEntry extends LanguageEntryV1, WithEffects {}

export interface ClassEntry extends ClassEntryV1, WithEffects {
  progression: ClassProgression;
}

export interface SubclassEntry extends SubclassEntryV1, WithEffects {
  spellcasting: Spellcasting | null;
}

export interface RaceEntry extends RaceEntryV1, WithEffects {
  size: Size | null;
}

export interface SubraceEntry extends SubraceEntryV1, WithEffects {
  size: Size | null;
  replaces?: SubraceReplaces;
}

export interface BackgroundEntry extends BackgroundEntryV1, WithEffects {}

// Held features of the same class, or without a class those of the race, background and feats, that the entry takes
// the place of, each by name or slug.
interface WithReplaces {
  replaces?: string[];
}

export interface FeatEntry extends FeatEntryV1, WithEffects, WithReplaces {
  requires: Requirement | null;
  // A feat that can be taken more than once (Elemental Adept).
  repeatable?: boolean;
}

export interface FeatureEntry extends FeatureEntryV1, WithEffects, WithReplaces {
  requires: Requirement | null;
}

export interface ReferenceEntry extends ReferenceEntryV1, WithEffects {}

// Pack format 4.
export interface CreatureEntry extends EntryBase, CreatureData {}

export interface OptionalRule {
  id: string;
  name: string;
  text: TextBlock[];
}

export interface PackHeader {
  format: typeof PACK_FORMAT;
  formatVersion: typeof PACK_FORMAT_VERSION;
  id: string;
  name: string;
  version: number;
  edition: Edition;
  source: { name: string; url: string | null };
  licence: { name: string; url: string | null };
  attribution: string;
  notices: string[];
  optionalRules: OptionalRule[];
}

export interface PackEntries {
  classes: ClassEntry[];
  subclasses: SubclassEntry[];
  races: RaceEntry[];
  subraces: SubraceEntry[];
  backgrounds: BackgroundEntry[];
  feats: FeatEntry[];
  features: FeatureEntry[];
  spells: SpellEntry[];
  items: ItemEntry[];
  magicItems: MagicItemEntry[];
  tools: ToolEntry[];
  languages: LanguageEntry[];
  creatures: CreatureEntry[];
  references: ReferenceEntry[];
}

export interface PackFile extends PackHeader {
  entries: PackEntries;
}

// Format 3 added the spellList effect and format 4 creatures, companions and their rules. Format 2 and 3 entries are
// read with the same lists, creatures empty when left out, as a stored header can lag behind the current format.
export interface PackFileV2 extends Omit<PackFile, 'formatVersion'> {
  formatVersion: 2 | 3;
}

export interface PackEntriesV1 {
  classes: ClassEntryV1[];
  subclasses: SubclassEntryV1[];
  races: RaceEntryV1[];
  subraces: SubraceEntryV1[];
  backgrounds: BackgroundEntryV1[];
  feats: FeatEntryV1[];
  features: FeatureEntryV1[];
  spells: SpellEntryV1[];
  items: ItemEntryV1[];
  magicItems: MagicItemEntryV1[];
  tools: ToolEntryV1[];
  languages: LanguageEntryV1[];
  references: ReferenceEntryV1[];
}

export interface PackFileV1 extends Omit<PackHeader, 'formatVersion'> {
  formatVersion: 1;
  entries: PackEntriesV1;
}

export const ENTRY_KEYS = {
  class: 'classes',
  subclass: 'subclasses',
  race: 'races',
  subrace: 'subraces',
  background: 'backgrounds',
  feat: 'feats',
  feature: 'features',
  spell: 'spells',
  item: 'items',
  'magic-item': 'magicItems',
  tool: 'tools',
  language: 'languages',
  creature: 'creatures',
  reference: 'references',
} as const satisfies Record<EntryType, keyof PackEntries>;

export type EntryOf<T extends EntryType> = PackEntries[(typeof ENTRY_KEYS)[T]][number];

export type EntryV1Of<T extends EntryTypeV1> = PackEntriesV1[(typeof ENTRY_KEYS)[T]][number];

export type LibraryEntry = {
  [T in EntryType]: { id: string; packId: string; type: T; entry: EntryOf<T> };
}[EntryType];

export type LibraryEntryOf<T extends EntryType> = Extract<LibraryEntry, { type: T }>;

export type HomebrewEntry = LibraryEntry & { createdAt: number; updatedAt: number };

export interface InstalledPack extends PackHeader {
  entryCount: number;
  importedAt: number;
}

export interface HomebrewPack {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export interface LibraryRef {
  packId: string;
  entryId: string;
}

export function entryIdPrefix(packId: string, type: EntryType | 'rule'): string {
  return `${packId}:${type}:`;
}

export function isEntryIdOf(id: string, packId: string, type: EntryType | 'rule'): boolean {
  const prefix = entryIdPrefix(packId, type);
  return id.startsWith(prefix) && SLUG_PATTERN.test(id.slice(prefix.length));
}

export function packIdOf(entryId: string): string {
  const end = entryId.indexOf(':');
  return end === -1 ? entryId : entryId.slice(0, end);
}

export function isHomebrewPackId(id: string): boolean {
  return id === HOMEBREW_PACK_ID || id.startsWith(`${HOMEBREW_PACK_ID}-`);
}

export function isCorePackId(id: string): boolean {
  return CORE_PACK_IDS.includes(id);
}

export function isReservedPackId(id: string): boolean {
  return isCorePackId(id) || isHomebrewPackId(id);
}

export function homebrewPackId(suffix: string): string {
  return `${HOMEBREW_PACK_ID}-${suffix}`;
}

export function homebrewEntryId(packId: string, type: EntryType, slug: string): string {
  return `${entryIdPrefix(packId, type)}${slug}`;
}

// What homebrew made before there were homebrew packs turns into.
export function firstHomebrewPack(now: number): HomebrewPack {
  return { id: HOMEBREW_PACK_ID, name: HOMEBREW_PACK_NAME, createdAt: now, updatedAt: now };
}

// Rows stored before entries could belong to an optional rule.
export function withEntryRule<T extends { entry: object }>(row: T): T {
  return 'rule' in row.entry ? row : { ...row, entry: { ...row.entry, rule: null } };
}

// Rows stored before subclasses carried their printed full name.
export function withSubclassTitle<T extends { type: string; entry: { name: string } }>(row: T): T {
  if (row.type !== 'subclass' || 'title' in row.entry) {
    return row;
  }
  return { ...row, entry: { ...row.entry, title: row.entry.name } };
}

export function libraryRefOf(entry: Pick<LibraryEntry, 'id' | 'packId'>): LibraryRef {
  return { packId: entry.packId, entryId: entry.id };
}

export function packHeaderOf(pack: PackHeader): PackHeader {
  return {
    format: pack.format,
    formatVersion: pack.formatVersion,
    id: pack.id,
    name: pack.name,
    version: pack.version,
    edition: pack.edition,
    source: { ...pack.source },
    licence: { ...pack.licence },
    attribution: pack.attribution,
    notices: [...pack.notices],
    optionalRules: [...pack.optionalRules],
  };
}

export function libraryEntriesOf(pack: PackFile): LibraryEntry[] {
  const wrap = <T extends EntryType>(type: T, entries: readonly EntryOf<T>[]) =>
    entries.map((entry) => ({ id: entry.id, packId: pack.id, type, entry }));
  const { entries } = pack;
  return [
    ...wrap('class', entries.classes),
    ...wrap('subclass', entries.subclasses),
    ...wrap('race', entries.races),
    ...wrap('subrace', entries.subraces),
    ...wrap('background', entries.backgrounds),
    ...wrap('feat', entries.feats),
    ...wrap('feature', entries.features),
    ...wrap('spell', entries.spells),
    ...wrap('item', entries.items),
    ...wrap('magic-item', entries.magicItems),
    ...wrap('tool', entries.tools),
    ...wrap('language', entries.languages),
    ...wrap('creature', entries.creatures),
    ...wrap('reference', entries.references),
  ];
}

function entriesOfType<T extends EntryType>(entries: readonly LibraryEntry[], type: T): EntryOf<T>[] {
  return entries.filter((entry): entry is LibraryEntryOf<T> => entry.type === type).map((entry) => entry.entry);
}

export function packFileOf(header: PackHeader, entries: readonly LibraryEntry[]): PackFile {
  return {
    ...packHeaderOf(header),
    entries: {
      classes: entriesOfType(entries, 'class'),
      subclasses: entriesOfType(entries, 'subclass'),
      races: entriesOfType(entries, 'race'),
      subraces: entriesOfType(entries, 'subrace'),
      backgrounds: entriesOfType(entries, 'background'),
      feats: entriesOfType(entries, 'feat'),
      features: entriesOfType(entries, 'feature'),
      spells: entriesOfType(entries, 'spell'),
      items: entriesOfType(entries, 'item'),
      magicItems: entriesOfType(entries, 'magic-item'),
      tools: entriesOfType(entries, 'tool'),
      languages: entriesOfType(entries, 'language'),
      creatures: entriesOfType(entries, 'creature'),
      references: entriesOfType(entries, 'reference'),
    },
  };
}

export function entryTextLength(blocks: readonly TextBlock[]): number {
  let total = 0;
  for (const block of blocks) {
    switch (block.kind) {
      case 'paragraph':
        total += (block.lead?.length ?? 0) + block.text.length;
        break;
      case 'list':
        total += block.items.reduce((sum, item) => sum + item.length, 0);
        break;
      case 'table':
        total +=
          (block.caption?.length ?? 0) +
          block.header.reduce((sum, cell) => sum + cell.length, 0) +
          block.rows.reduce((sum, row) => sum + row.reduce((rowSum, cell) => rowSum + cell.length, 0), 0);
        break;
    }
  }
  return total;
}

export function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (let index = 0; index < text.length; index += 1) {
    const unit = text.charCodeAt(index);
    if (unit < 0x80) {
      bytes += 1;
    } else if (unit < 0x800) {
      bytes += 2;
    } else if (unit >= 0xd800 && unit <= 0xdbff && index + 1 < text.length) {
      const next = text.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        index += 1;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
  }
  return bytes;
}
