import type { FieldIssue } from '../characterInput';
import type { CompanionRole, CreatureRule, Summons } from '../creature';
import {
  blankCreatureFilterForm,
  creatureFilterFields,
  creatureFilterFormFrom,
  creatureFilterMoreFilled,
  creatureFilterOf,
  type CreatureFilterForm,
} from '../creatureFilterForm';
import { creatureRuleFields, creatureRuleOf, creatureRulePartsFrom, type CreatureRuleParts, type EffectFormIssues } from '../effectForm';
import type { Issues } from '../effectFormParts';

export const SUMMONS_PREFIX = 'summons';

// The fields of the creatures part and of each rule, under these prefixes in the spell form.
export type SummonsField = `${typeof SUMMONS_PREFIX}.${string}`;
type RulePrefix = `${typeof SUMMONS_PREFIX}.rules.${string}`;

// `role` '' for a spell without a summons. `id`: the stored id, kept on an edit; a new summons takes its role's.
export interface SummonsForm {
  id: string | null;
  role: CompanionRole | '';
  creatures: CreatureFilterForm;
  rules: CreatureRuleParts[];
}

export type SummonsIssues = Partial<Record<SummonsField, FieldIssue>>;

export function summonsRulePrefix(index: number): RulePrefix {
  return `${SUMMONS_PREFIX}.rules.${String(index)}`;
}

export function blankSummonsForm(): SummonsForm {
  return { id: null, role: '', creatures: blankCreatureFilterForm(), rules: [] };
}

export function summonsFormFrom(summons: Summons | undefined): SummonsForm {
  return summons === undefined
    ? blankSummonsForm()
    : { id: summons.id, role: summons.role, creatures: creatureFilterFormFrom(summons.creatures), rules: (summons.rules ?? []).map(creatureRulePartsFrom) };
}

function prefixed(issues: Issues, prefix: string): SummonsIssues {
  return Object.fromEntries(Object.entries(issues).flatMap(([field, issue]) => (issue === undefined ? [] : [[`${prefix}.${field}`, issue]])));
}

// The issues of the part under `prefix`, by the fields of the effect forms' creature parts it shows.
export function summonsIssuesUnder(issues: Partial<Record<string, FieldIssue>>, prefix: string): EffectFormIssues {
  return Object.fromEntries(
    Object.entries(issues).flatMap(([field, issue]) => (issue !== undefined && field.startsWith(`${prefix}.`) ? [[field.slice(prefix.length + 1), issue]] : [])),
  );
}

export function parseSummons(form: SummonsForm): { ok: true; summons: Summons | null } | { ok: false; issues: SummonsIssues } {
  if (form.role === '') {
    return { ok: true, summons: null };
  }
  const own: Issues = {};
  const creatures = creatureFilterOf(form.creatures, false, own);
  const issues = prefixed(own, SUMMONS_PREFIX);
  const rules: CreatureRule[] = [];
  form.rules.forEach((parts, index) => {
    const ruleIssues: Issues = {};
    const rule = creatureRuleOf(parts, ruleIssues);
    Object.assign(issues, prefixed(ruleIssues, summonsRulePrefix(index)));
    if (rule !== undefined) {
      rules.push(rule);
    }
  });
  if (creatures === undefined || rules.length < form.rules.length) {
    return { ok: false, issues };
  }
  return { ok: true, summons: { id: form.id ?? form.role, role: form.role, creatures, ...(rules.length === 0 ? {} : { rules }) } };
}

const underSummons = (field: string): SummonsField => `${SUMMONS_PREFIX}.${field}`;

// The creatures' limits, shown under More.
export function summonsMoreFields(form: SummonsForm): SummonsField[] {
  return creatureFilterFields(form.creatures).more.map(underSummons);
}

export function summonsMoreFilled(form: SummonsForm): boolean {
  return creatureFilterMoreFilled(form.creatures);
}

// A widen rule's limits, shown under More as on a creature rule effect.
export function summonsRuleMoreFields(rule: CreatureRuleParts, index: number): SummonsField[] {
  return creatureRuleFields(rule).more.map((field) => `${summonsRulePrefix(index)}.${field}` as const);
}

export function summonsRuleMoreFilled(rule: CreatureRuleParts): boolean {
  return rule.rule === 'widen' && creatureFilterMoreFilled(rule.widen);
}

export function summonsRuleFields(rule: CreatureRuleParts, index: number): SummonsField[] {
  const { own, more } = creatureRuleFields(rule);
  return [...own, ...more].map((field) => `${summonsRulePrefix(index)}.${field}` as const);
}

// The fields in the order shown.
export function summonsFields(form: SummonsForm): SummonsField[] {
  if (form.role === '') {
    return [];
  }
  return [
    ...creatureFilterFields(form.creatures).own.map(underSummons),
    ...summonsMoreFields(form),
    ...form.rules.flatMap(summonsRuleFields),
  ];
}
