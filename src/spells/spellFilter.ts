import type { TFunction } from 'i18next';
import { DAMAGE_TYPES, type DamageType } from '@/domain/creature';
import { SPELL_SCHOOLS, type SpellEntry, type SpellSchool } from '@/domain/pack';
import type { Spell } from '@/domain/play';
import { containsSearch, searchNeedle, upperFirst } from '@/library/libraryView';
import { keptWhenPreparedOnly } from './spellView';
import { castingKind, spellDamageTypes, spellDoes, type CastingKind, type SpellDoes } from './spellVisual';

export const CASTING_KINDS = ['action', 'bonus', 'reaction', 'longer'] as const satisfies readonly CastingKind[];
export const SPELL_DOES = ['damage', 'healing', 'conditions', 'utility'] as const satisfies readonly SpellDoes[];
export const SPELL_CHECKS = ['save', 'attack'] as const;
export const CONCENTRATION_FILTERS = ['any', 'yes', 'no'] as const;

export type SpellCheckKind = (typeof SPELL_CHECKS)[number];
export type ConcentrationFilter = (typeof CONCENTRATION_FILTERS)[number];

export interface SpellFilters {
  query: string;
  cast: readonly CastingKind[];
  does: readonly SpellDoes[];
  damage: readonly DamageType[];
  check: readonly SpellCheckKind[];
  concentration: ConcentrationFilter;
  school: readonly SpellSchool[];
  preparedOnly: boolean;
}

export const EMPTY_FILTERS: SpellFilters = {
  query: '',
  cast: [],
  does: [],
  damage: [],
  check: [],
  concentration: 'any',
  school: [],
  preparedOnly: false,
};

export interface EntryFilterFacts {
  cast: CastingKind;
  does: readonly SpellDoes[];
  damage: readonly DamageType[];
  checks: readonly SpellCheckKind[];
  school: SpellSchool;
}

// `entry` is null for a spell added by hand and while the library loads.
export interface SpellFilterFacts {
  name: string;
  concentration: boolean;
  kept: boolean;
  entry: EntryFilterFacts | null;
}

export type FilterChoice =
  | { group: 'cast'; value: CastingKind }
  | { group: 'does'; value: SpellDoes }
  | { group: 'damage'; value: DamageType }
  | { group: 'check'; value: SpellCheckKind }
  | { group: 'concentration'; value: Exclude<ConcentrationFilter, 'any'> }
  | { group: 'school'; value: SpellSchool }
  | { group: 'preparedOnly' };

export type ChoiceGroup = Extract<FilterChoice['group'], 'cast' | 'does' | 'damage' | 'check' | 'school'>;

export const CHOICE_GROUPS = ['cast', 'does', 'damage', 'check', 'school'] as const satisfies readonly ChoiceGroup[];

const factsOfEntry = new WeakMap<SpellEntry, EntryFilterFacts>();

export function entryFilterFacts(entry: SpellEntry): EntryFilterFacts {
  const known = factsOfEntry.get(entry);
  if (known !== undefined) {
    return known;
  }
  const facts: EntryFilterFacts = {
    cast: castingKind(entry.castingTime),
    does: spellDoes(entry),
    damage: spellDamageTypes(entry),
    checks: SPELL_CHECKS.filter((check) => entry[check] !== undefined),
    school: entry.school,
  };
  factsOfEntry.set(entry, facts);
  return facts;
}

export function spellFilterFacts(spell: Spell, entry: SpellEntry | null): SpellFilterFacts {
  return {
    name: spell.name,
    concentration: spell.concentration,
    kept: keptWhenPreparedOnly(spell),
    entry: entry === null ? null : entryFilterFacts(entry),
  };
}

function anyOf<T>(chosen: readonly T[], has: (value: T) => boolean): boolean {
  return chosen.length === 0 || chosen.some(has);
}

function entryGroupsActive(filters: SpellFilters): boolean {
  return CHOICE_GROUPS.some((group) => filters[group].length > 0);
}

function entryMatches(entry: EntryFilterFacts, filters: SpellFilters): boolean {
  return (
    anyOf(filters.cast, (cast) => entry.cast === cast) &&
    anyOf(filters.does, (does) => entry.does.includes(does)) &&
    anyOf(filters.damage, (type) => entry.damage.includes(type)) &&
    anyOf(filters.check, (check) => entry.checks.includes(check)) &&
    anyOf(filters.school, (school) => entry.school === school)
  );
}

export function spellMatches(facts: SpellFilterFacts, filters: SpellFilters): boolean {
  const needle = searchNeedle(filters.query);
  if (needle !== '' && !containsSearch(facts.name, needle)) {
    return false;
  }
  if (filters.concentration !== 'any' && facts.concentration !== (filters.concentration === 'yes')) {
    return false;
  }
  if (filters.preparedOnly && !facts.kept) {
    return false;
  }
  return facts.entry === null ? !entryGroupsActive(filters) : entryMatches(facts.entry, filters);
}

export function choicesOf(group: ChoiceGroup): FilterChoice[] {
  switch (group) {
    case 'cast':
      return CASTING_KINDS.map((value) => ({ group, value }));
    case 'does':
      return SPELL_DOES.map((value) => ({ group, value }));
    case 'damage':
      return DAMAGE_TYPES.map((value) => ({ group, value }));
    case 'check':
      return SPELL_CHECKS.map((value) => ({ group, value }));
    case 'school':
      return SPELL_SCHOOLS.map((value) => ({ group, value }));
  }
}

export function isOn(filters: SpellFilters, choice: FilterChoice): boolean {
  switch (choice.group) {
    case 'cast':
      return filters.cast.includes(choice.value);
    case 'does':
      return filters.does.includes(choice.value);
    case 'damage':
      return filters.damage.includes(choice.value);
    case 'check':
      return filters.check.includes(choice.value);
    case 'school':
      return filters.school.includes(choice.value);
    case 'concentration':
      return filters.concentration === choice.value;
    case 'preparedOnly':
      return filters.preparedOnly;
  }
}

export function activeFilters(filters: SpellFilters): FilterChoice[] {
  const concentration: FilterChoice[] = filters.concentration === 'any' ? [] : [{ group: 'concentration', value: filters.concentration }];
  const ofGroup = (group: ChoiceGroup) => choicesOf(group).filter((choice) => isOn(filters, choice));
  return [
    ...ofGroup('cast'),
    ...ofGroup('does'),
    ...ofGroup('damage'),
    ...ofGroup('check'),
    ...concentration,
    ...ofGroup('school'),
    ...(filters.preparedOnly ? [{ group: 'preparedOnly' } as const] : []),
  ];
}

export function filterKey(choice: FilterChoice): string {
  return choice.group === 'preparedOnly' ? choice.group : `${choice.group}:${choice.value}`;
}

function toggled<T>(chosen: readonly T[], value: T): readonly T[] {
  return chosen.includes(value) ? chosen.filter((other) => other !== value) : [...chosen, value];
}

export function withToggled(filters: SpellFilters, choice: FilterChoice): SpellFilters {
  switch (choice.group) {
    case 'cast':
      return { ...filters, cast: toggled(filters.cast, choice.value) };
    case 'does':
      return { ...filters, does: toggled(filters.does, choice.value) };
    case 'damage':
      return { ...filters, damage: toggled(filters.damage, choice.value) };
    case 'check':
      return { ...filters, check: toggled(filters.check, choice.value) };
    case 'school':
      return { ...filters, school: toggled(filters.school, choice.value) };
    case 'concentration':
      return { ...filters, concentration: filters.concentration === choice.value ? 'any' : choice.value };
    case 'preparedOnly':
      return { ...filters, preparedOnly: !filters.preparedOnly };
  }
}

export function withoutFilter(filters: SpellFilters, choice: FilterChoice): SpellFilters {
  return isOn(filters, choice) ? withToggled(filters, choice) : filters;
}

export function withoutChoices(filters: SpellFilters): SpellFilters {
  return { ...EMPTY_FILTERS, query: filters.query };
}

export function chipAfterRemoval(chips: readonly FilterChoice[], index: number): FilterChoice | null {
  return chips[index + 1] ?? chips[index - 1] ?? null;
}

export function filterLabel(choice: FilterChoice, t: TFunction): string {
  switch (choice.group) {
    case 'cast':
      return t(`spells.details.cast.${choice.value}`);
    case 'does':
      return t(`spells.filters.does.${choice.value}`);
    case 'damage':
      return t(`library.homebrew.creature.damageTypes.${choice.value}`);
    case 'check':
      return t(`spells.filters.check.${choice.value}`);
    case 'concentration':
      return t(`spells.filters.concentration.${choice.value}`);
    case 'school':
      return upperFirst(t(`library.schools.${choice.value}`));
    case 'preparedOnly':
      return t('spells.preparedOnly');
  }
}
