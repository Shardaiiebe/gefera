import { ALIGNMENT_TEXT, alignmentChoice, type Alignment } from '../alignment';
import type { FieldResult } from '../characterInput';
import {
  DAMAGE_TYPES,
  NONMAGICAL_ENDINGS,
  NONMAGICAL_KINDS,
  WEAPON_DAMAGE_TYPES,
  type DamageType,
  type NonmagicalKind,
  type WeaponDamageType,
} from '../creature';
import { plainLine, plainLines } from '../homebrewText';
import { PACK_LIMITS, type LibraryEntry } from '../pack';
import { NONE, parseRequiredText } from './shared';

export type CreatureAlignmentPick = 'none' | Alignment | 'unaligned' | 'other';

export interface CreatureAlignmentForm {
  alignment: CreatureAlignmentPick;
  otherAlignment: string;
}

const UNALIGNED = 'unaligned';

export const creatureAlignmentText = (alignment: Alignment) => ALIGNMENT_TEXT[alignment].toLowerCase();

export function creatureAlignmentForm(stored: string | null): CreatureAlignmentForm {
  if (stored === null) {
    return { alignment: 'none', otherAlignment: '' };
  }
  if (stored.trim().toLowerCase() === UNALIGNED) {
    return { alignment: 'unaligned', otherAlignment: '' };
  }
  const choice = alignmentChoice(stored);
  switch (choice.kind) {
    case 'none':
      return { alignment: 'none', otherAlignment: '' };
    case 'grid':
      return { alignment: choice.alignment, otherAlignment: '' };
    case 'other':
      return { alignment: 'other', otherAlignment: stored };
  }
}

// Stored as stat blocks print it: "chaotic evil", "unaligned".
export function parseCreatureAlignment({ alignment, otherAlignment }: CreatureAlignmentForm): FieldResult<string | null> {
  switch (alignment) {
    case 'none':
      return NONE;
    case 'unaligned':
      return { ok: true, value: UNALIGNED };
    case 'other':
      return parseRequiredText(otherAlignment, PACK_LIMITS.shortTextMaxLength);
    default:
      return { ok: true, value: creatureAlignmentText(alignment) };
  }
}

export const WEAPON_DAMAGE_PICKS = ['none', 'always', ...NONMAGICAL_KINDS] as const;

export type WeaponDamagePick = (typeof WEAPON_DAMAGE_PICKS)[number];
export type TickedDamageType = Exclude<DamageType, WeaponDamageType>;
export type WeaponDamageForm = Record<WeaponDamageType, WeaponDamagePick>;

export interface DamageTraitsForm {
  types: TickedDamageType[];
  weapons: WeaponDamageForm;
  // One entry per line.
  other: string;
}

const isDamageType = (text: string): text is DamageType => DAMAGE_TYPES.some((type) => type === text);
const isWeaponDamageType = (text: string): text is WeaponDamageType => WEAPON_DAMAGE_TYPES.some((type) => type === text);

export const TICKED_DAMAGE_TYPES = DAMAGE_TYPES.filter((type): type is TickedDamageType => !isWeaponDamageType(type));

function joinedWeaponTypes(types: readonly WeaponDamageType[]): string {
  return types.length < 3 ? types.join(' and ') : `${types.slice(0, -1).join(', ')}, and ${types.slice(-1).join('')}`;
}

function nonmagicalDamageLine(types: readonly WeaponDamageType[], kind: NonmagicalKind): string {
  return joinedWeaponTypes(types) + NONMAGICAL_ENDINGS[kind];
}

export function nonmagicalDamageLines(weapons: WeaponDamageForm): string[] {
  return NONMAGICAL_KINDS.flatMap((kind) => {
    const types = WEAPON_DAMAGE_TYPES.filter((type) => weapons[type] === kind);
    return types.length === 0 ? [] : [nonmagicalDamageLine(types, kind)];
  });
}

const WEAPON_TYPE_SETS = WEAPON_DAMAGE_TYPES.reduce<WeaponDamageType[][]>(
  (sets, type) => [...sets, ...sets.map((set) => [...set, type])],
  [[]],
).filter((set) => set.length > 0);

const NONMAGICAL_LINES = NONMAGICAL_KINDS.flatMap((kind) =>
  WEAPON_TYPE_SETS.map((types) => ({ line: nonmagicalDamageLine(types, kind), types, kind })),
);

const noWeaponDamage = (): WeaponDamageForm => ({ bludgeoning: 'none', piercing: 'none', slashing: 'none' });

// A stored weapon type is Always, a nonmagical line sets the types it names. A line giving a type a second choice, and
// any line that is neither, is an other line.
export function damageTraitsForm(stored: readonly string[]): DamageTraitsForm {
  const weapons = noWeaponDamage();
  for (const type of WEAPON_DAMAGE_TYPES) {
    if (stored.includes(type)) {
      weapons[type] = 'always';
    }
  }
  const other: string[] = [];
  for (const entry of stored) {
    if (isDamageType(entry)) {
      continue;
    }
    const nonmagical = NONMAGICAL_LINES.find(({ line }) => line === entry);
    if (nonmagical === undefined || nonmagical.types.some((type) => weapons[type] !== 'none')) {
      other.push(entry);
      continue;
    }
    for (const type of nonmagical.types) {
      weapons[type] = nonmagical.kind;
    }
  }
  return { types: TICKED_DAMAGE_TYPES.filter((type) => stored.includes(type)), weapons, other: other.join('\n') };
}

export function blankDamageTraits(): DamageTraitsForm {
  return { types: [], weapons: noWeaponDamage(), other: '' };
}

// The ticked and Always types, then the nonmagical lines, then the other lines. A list holding the same entries as
// `kept` keeps its order, so a stored list saves back unchanged.
export function parseDamageTraits(form: DamageTraitsForm, kept: readonly string[] | null): FieldResult<string[]> {
  const lines = plainLines(form.other);
  const entries = [
    ...DAMAGE_TYPES.filter((type) => (isWeaponDamageType(type) ? form.weapons[type] === 'always' : form.types.includes(type))),
    ...nonmagicalDamageLines(form.weapons),
    ...lines,
  ];
  if (entries.length > PACK_LIMITS.creatureDamageTraitsMax) {
    return { ok: false, issue: { kind: 'tooMany', max: PACK_LIMITS.creatureDamageTraitsMax } };
  }
  if (lines.some((line) => line.length > PACK_LIMITS.shortTextMaxLength)) {
    return { ok: false, issue: { kind: 'tooLong', max: PACK_LIMITS.shortTextMaxLength } };
  }
  if (new Set(entries).size < entries.length) {
    return { ok: false, issue: { kind: 'duplicate' } };
  }
  const same = kept !== null && kept.length === entries.length && kept.every((entry) => entries.includes(entry));
  return { ok: true, value: same ? [...kept] : entries };
}

export type DamageTypePick = DamageType | 'other';

export interface DamageTypeForm {
  type: DamageTypePick;
  otherType: string;
}

export function damageTypeForm(stored: string): DamageTypeForm {
  return isDamageType(stored) ? { type: stored, otherType: '' } : { type: 'other', otherType: stored };
}

export function damageTypeText({ type, otherType }: DamageTypeForm): string {
  return type === 'other' ? plainLine(otherType) : type;
}

export interface TraitOption {
  name: string;
  text: string;
  // The first creature that has it.
  creature: string;
}

// Each trait name once, with the text of the first creature that has it, leaving out the names in `taken`.
export function creatureTraitOptions(entries: readonly LibraryEntry[], taken: readonly string[]): TraitOption[] {
  const options = new Map<string, TraitOption>();
  for (const entry of entries) {
    if (entry.type !== 'creature') {
      continue;
    }
    for (const trait of entry.entry.traits) {
      if (!options.has(trait.name) && !taken.includes(trait.name)) {
        options.set(trait.name, { name: trait.name, text: trait.text, creature: entry.entry.name });
      }
    }
  }
  return [...options.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

export function matchingTraits(options: readonly TraitOption[], query: string): readonly TraitOption[] {
  const needle = query.trim().toLocaleLowerCase('en');
  return needle === '' ? options : options.filter((option) => option.name.toLocaleLowerCase('en').includes(needle));
}
