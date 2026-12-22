import { ABILITIES, type Ability } from '@/rules/abilities';
import { CLASS_DEFAULTS } from '@/rules/classDefaults';
import type { ClassProgression } from './effects';
import type {
  ClassEntry,
  ClassEntryV1,
  EntryBaseV1,
  EntryOf,
  EntryTypeV1,
  EntryV1Of,
  Fact,
  LibraryEntry,
  LibraryEntryOf,
  PackFile,
  PackFileV1,
  PackFileV2,
  SpellAttack,
  SpellDamage,
  SpellEntry,
} from './pack';

export type LibraryEntryV1 = {
  [T in EntryTypeV1]: { id: string; packId: string; type: T; entry: EntryV1Of<T> };
}[EntryTypeV1];

const ABILITY_BY_NAME: Readonly<Record<string, Ability>> = {
  strength: 'str',
  dexterity: 'dex',
  constitution: 'con',
  intelligence: 'int',
  wisdom: 'wis',
  charisma: 'cha',
};

const SAVES_FACT = 'saving throws';

export function savesFromFacts(facts: readonly Fact[]): Ability[] {
  const fact = facts.find((candidate) => candidate.label.trim().toLowerCase() === SAVES_FACT);
  if (fact === undefined) {
    return [];
  }
  const named = fact.value
    .toLowerCase()
    .split(/,|\band\b/)
    .map((name) => ABILITY_BY_NAME[name.trim()]);
  return ABILITIES.filter((ability) => named.includes(ability));
}

export function minimalProgression(saves: Ability[]): ClassProgression {
  return {
    saves,
    proficiencies: [],
    multiclass: { prerequisites: [], proficiencies: [] },
    spellcasting: null,
    subclassLevel: 3,
    asiLevels: [4, 8, 12, 16, 19],
    startingEquipment: { fixed: [], choices: [] },
    startingGold: null,
  };
}

function slugOfEntryId(id: string): string {
  return id.slice(id.lastIndexOf(':') + 1);
}

function upgradeClass(entry: ClassEntryV1): ClassEntry {
  const known = CLASS_DEFAULTS[slugOfEntryId(entry.id)];
  const progression = known === undefined ? minimalProgression(savesFromFacts(entry.facts)) : structuredClone(known);
  return { ...entry, effects: [], progression };
}

const withEffects = <E extends EntryBaseV1>(entry: E) => ({ ...entry, effects: [] });
const withSize = <E extends EntryBaseV1>(entry: E) => ({ ...entry, effects: [], size: null });
const withRequires = <E extends EntryBaseV1>(entry: E) => ({ ...entry, effects: [], requires: null });
const withGear = <E extends EntryBaseV1>(entry: E) => ({ ...entry, effects: [], weapon: null, armor: null });

const UPGRADES: { [T in EntryTypeV1]: (entry: EntryV1Of<T>) => EntryOf<T> } = {
  class: upgradeClass,
  subclass: (entry) => ({ ...entry, effects: [], spellcasting: null }),
  race: withSize,
  subrace: withSize,
  background: withEffects,
  feat: withRequires,
  feature: withRequires,
  spell: withEffects,
  item: (entry) => ({ ...withGear(entry), focus: null }),
  'magic-item': withGear,
  tool: withEffects,
  language: withEffects,
  reference: withEffects,
};

export function upgradePackV1(pack: PackFileV1): PackFileV2 {
  const { entries } = pack;
  return {
    ...pack,
    formatVersion: 2,
    entries: {
      classes: entries.classes.map(UPGRADES.class),
      subclasses: entries.subclasses.map(UPGRADES.subclass),
      races: entries.races.map(UPGRADES.race),
      subraces: entries.subraces.map(UPGRADES.subrace),
      backgrounds: entries.backgrounds.map(UPGRADES.background),
      feats: entries.feats.map(UPGRADES.feat),
      features: entries.features.map(UPGRADES.feature),
      spells: entries.spells.map(UPGRADES.spell),
      items: entries.items.map(UPGRADES.item),
      magicItems: entries.magicItems.map(UPGRADES['magic-item']),
      tools: entries.tools.map(UPGRADES.tool),
      languages: entries.languages.map(UPGRADES.language),
      creatures: [],
      references: entries.references.map(UPGRADES.reference),
    },
  };
}

export function upgradePackV2(pack: PackFileV2): PackFile {
  return { ...pack, formatVersion: 4 };
}

export function upgradeLibraryEntryV1(row: LibraryEntryV1): LibraryEntry {
  switch (row.type) {
    case 'class':
      return { ...row, entry: UPGRADES.class(row.entry) };
    case 'subclass':
      return { ...row, entry: UPGRADES.subclass(row.entry) };
    case 'race':
      return { ...row, entry: UPGRADES.race(row.entry) };
    case 'subrace':
      return { ...row, entry: UPGRADES.subrace(row.entry) };
    case 'background':
      return { ...row, entry: UPGRADES.background(row.entry) };
    case 'feat':
      return { ...row, entry: UPGRADES.feat(row.entry) };
    case 'feature':
      return { ...row, entry: UPGRADES.feature(row.entry) };
    case 'spell':
      return { ...row, entry: UPGRADES.spell(row.entry) };
    case 'item':
      return { ...row, entry: UPGRADES.item(row.entry) };
    case 'magic-item':
      return { ...row, entry: UPGRADES['magic-item'](row.entry) };
    case 'tool':
      return { ...row, entry: UPGRADES.tool(row.entry) };
    case 'language':
      return { ...row, entry: UPGRADES.language(row.entry) };
    case 'reference':
      return { ...row, entry: UPGRADES.reference(row.entry) };
  }
}

// Rows stored before pack format 2.
export function isLibraryEntryV1(row: LibraryEntryV1 | LibraryEntry): row is LibraryEntryV1 {
  return !('effects' in row.entry);
}

// Spells written before spell lines keep the spell attack or the save in their damage.
export interface LegacySpellDamage extends SpellDamage {
  attack?: Exclude<SpellAttack, 'weapon'>;
  save?: Ability;
}

export type LegacySpellRow = Omit<LibraryEntryOf<'spell'>, 'entry'> & {
  entry: Omit<SpellEntry, 'damage'> & { damage?: LegacySpellDamage };
};

export function hasLegacyHit(spell: { damage?: LegacySpellDamage }): boolean {
  return spell.damage?.attack !== undefined || spell.damage?.save !== undefined;
}

export function liftSpellHit<S extends { damage?: LegacySpellDamage }>({ damage, ...spell }: S) {
  if (damage === undefined) {
    return spell;
  }
  const { attack, save, ...lifted } = damage;
  return {
    ...spell,
    ...(attack === undefined ? {} : { attack }),
    ...(save === undefined ? {} : { save: { ability: save } }),
    damage: lifted,
  };
}
