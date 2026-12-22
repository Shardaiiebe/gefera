import { ABILITIES, type Ability } from '@/rules/abilities';
import { CHARACTER_LIMITS } from '../character';
import { parseOptionalNumberField, type FieldIssue, type FieldResult } from '../characterInput';
import type { ArmorClass, Requirement, Size } from '../effects';
import { plainLine } from '../homebrewText';
import { PACK_LIMITS } from '../pack';
import { FEATURE_LEVEL } from '../packSchema';

export type RequirementField = 'requiresLevel' | 'requiresText' | `requiresAll.${Ability}` | `requiresAny.${Ability}`;

export type ScoreForm = Record<Ability, string>;

export interface RequirementForm {
  level: string;
  abilities: ScoreForm;
  anyAbility: ScoreForm;
  armor: ArmorClass | '';
  spellcaster: boolean;
  races: string[];
  sizes: Size[];
  features: string[];
  spells: string[];
  text: string;
}

type RequirementIssues = Partial<Record<RequirementField, FieldIssue>>;

type RequirementResult = { ok: true; requirement: Requirement | null } | { ok: false; issues: RequirementIssues };

export const REQUIREMENT_FIELDS: readonly RequirementField[] = [
  'requiresLevel',
  ...ABILITIES.map((ability) => `requiresAll.${ability}` as const),
  ...ABILITIES.map((ability) => `requiresAny.${ability}` as const),
  'requiresText',
];

function blankScores(): ScoreForm {
  return { str: '', dex: '', con: '', int: '', wis: '', cha: '' };
}

function scoresFrom(minimums: readonly { ability: Ability; min: number }[] | undefined): ScoreForm {
  const scores = blankScores();
  for (const { ability, min } of minimums ?? []) {
    scores[ability] = String(min);
  }
  return scores;
}

export function blankRequirementForm(): RequirementForm {
  return {
    level: '',
    abilities: blankScores(),
    anyAbility: blankScores(),
    armor: '',
    spellcaster: false,
    races: [],
    sizes: [],
    features: [],
    spells: [],
    text: '',
  };
}

export function requirementFormFrom(requirement: Requirement | null): RequirementForm {
  if (requirement === null) {
    return blankRequirementForm();
  }
  return {
    level: requirement.level === undefined ? '' : String(requirement.level),
    abilities: scoresFrom(requirement.abilities),
    anyAbility: scoresFrom(requirement.anyAbility),
    armor: requirement.armor ?? '',
    spellcaster: requirement.spellcaster === true,
    races: [...(requirement.origin?.races ?? [])],
    sizes: [...(requirement.origin?.sizes ?? [])],
    features: [...(requirement.features ?? [])],
    spells: [...(requirement.spells ?? [])],
    text: requirement.text ?? '',
  };
}

export function requirementFilled(form: RequirementForm): boolean {
  return (
    [form.level, form.text, ...Object.values(form.abilities), ...Object.values(form.anyAbility)].some((text) => text.trim() !== '') ||
    form.armor !== '' ||
    form.spellcaster ||
    [form.races, form.sizes, form.features, form.spells].some((list) => list.length > 0)
  );
}

type ScoreResults = { ability: Ability; result: FieldResult<number | null> }[];

function parseScores(scores: ScoreForm): ScoreResults {
  return ABILITIES.map((ability) => ({
    ability,
    result: parseOptionalNumberField(scores[ability], CHARACTER_LIMITS.abilityScore),
  }));
}

type Minimum = { ability: Ability; min: number };

function minimumsOf(results: ScoreResults): Minimum[] {
  return results.flatMap(({ ability, result }) => (result.ok && result.value !== null ? [{ ability, min: result.value }] : []));
}

// The stored order when the same values come back, so an edit doesn't re-sort them; else the form's order.
function inKeptOrder<T>(values: readonly T[], kept: readonly T[] | undefined): T[] {
  const stored = [...new Set(kept ?? [])];
  const same = stored.length === new Set(values).size && values.every((value) => stored.includes(value));
  return same ? stored : [...values];
}

function minimumsInKeptOrder(minimums: readonly Minimum[], kept: readonly Minimum[] | undefined): Minimum[] {
  const order = inKeptOrder(
    minimums.map(({ ability }) => ability),
    kept?.map(({ ability }) => ability),
  );
  return order.flatMap((ability) => minimums.filter((minimum) => minimum.ability === ability));
}

// `kept`: the requirement being edited, whose order of abilities and sizes stays while the same ones are filled in.
export function parseRequirementForm(form: RequirementForm, kept: Requirement | null): RequirementResult {
  const issues: RequirementIssues = {};
  const level = parseOptionalNumberField(form.level, FEATURE_LEVEL);
  if (!level.ok) {
    issues.requiresLevel = level.issue;
  }
  const all = parseScores(form.abilities);
  const any = parseScores(form.anyAbility);
  for (const { ability, result } of all) {
    if (!result.ok) {
      issues[`requiresAll.${ability}`] = result.issue;
    }
  }
  for (const { ability, result } of any) {
    if (!result.ok) {
      issues[`requiresAny.${ability}`] = result.issue;
    }
  }
  const anyMinimums = minimumsInKeptOrder(minimumsOf(any), kept?.anyAbility);
  const lone = anyMinimums.length === 1 ? anyMinimums[0] : undefined;
  if (lone !== undefined) {
    issues[`requiresAny.${lone.ability}`] = { kind: 'anyAbilityTwo' };
  }
  const textValue = plainLine(form.text);
  const text: FieldResult<string> =
    textValue.length > PACK_LIMITS.textMaxLength
      ? { ok: false, issue: { kind: 'tooLong', max: PACK_LIMITS.textMaxLength } }
      : { ok: true, value: textValue };
  if (!text.ok) {
    issues.requiresText = text.issue;
  }
  if (!level.ok || !text.ok || Object.keys(issues).length > 0) {
    return { ok: false, issues };
  }
  const abilities = minimumsInKeptOrder(minimumsOf(all), kept?.abilities);
  const origin = {
    ...(form.races.length === 0 ? {} : { races: [...form.races] }),
    ...(form.sizes.length === 0 ? {} : { sizes: inKeptOrder(form.sizes, kept?.origin?.sizes) }),
  };
  const requirement: Requirement = {
    ...(level.value === null ? {} : { level: level.value }),
    ...(form.features.length === 0 ? {} : { features: [...form.features] }),
    ...(form.spells.length === 0 ? {} : { spells: [...form.spells] }),
    ...(abilities.length === 0 ? {} : { abilities }),
    ...(anyMinimums.length === 0 ? {} : { anyAbility: anyMinimums }),
    ...(form.armor === '' ? {} : { armor: form.armor }),
    ...(form.spellcaster ? { spellcaster: true as const } : {}),
    ...(Object.keys(origin).length === 0 ? {} : { origin }),
    ...(text.value === '' ? {} : { text: text.value }),
  };
  return { ok: true, requirement: Object.keys(requirement).length === 0 ? null : requirement };
}
