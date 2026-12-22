import { ABILITIES, type Ability } from '@/rules/abilities';
import { parseBonusField, parseNumberField, parseOptionalNumberField, type EffectRule, type FieldIssue, type FieldResult } from './characterInput';
import type { LineWhen, Value, When } from './effects';
import { plainLine } from './homebrewText';
import type { LevelStepForm } from './homebrewForm/levelSteps';
import { stepsFromTable, tableFromSteps, type LevelStep } from './levelSteps';
import { PACK_LIMITS } from './pack';
import { EFFECT_LIMITS, FEATURE_LEVEL } from './packSchema';
import { parseRecoveryForm, RECOVERY_FORM_TEXT_FIELDS, type RecoveryForm } from './resourceInput';
import type { Recovery } from './play';

export const DIVIDES = [1, 2, 3] as const;
export const VALUE_PREFIX = 'amount';

export type StepForm = LevelStepForm;
export type WhenForm = When | '';

export interface ValueForm {
  kind: Value['kind'];
  fixed: string;
  steps: StepForm[];
  ability: Ability;
  plus: string;
  min: string;
  times: string;
  divide: (typeof DIVIDES)[number];
  roundUp: boolean;
}

export type StepFields<P extends string> = P | `${P}.${string}.level` | `${P}.${string}.value`;
export type ValueFields<P extends string> = P | `${P}.fixed` | `${P}.plus` | `${P}.min` | `${P}.times` | `${P}.divide` | StepFields<`${P}.steps`>;

export type Issues = Partial<Record<string, FieldIssue>>;
export type Parsed<T> = { ok: true; value: T } | { ok: false; issues: Issues };

export function firstStep(): StepForm {
  return { level: '1', value: '' };
}

export function blankValueForm(): ValueForm {
  return { kind: 'fixed', fixed: '', steps: [firstStep()], ability: ABILITIES[0], plus: '', min: '', times: '', divide: 1, roundUp: false };
}

export const text = (value: number | undefined) => (value === undefined ? '' : String(value));

export function stepForms<T>(steps: readonly LevelStep<T>[], valueText: (value: T) => string): StepForm[] {
  return steps.map((step) => ({ level: String(step.level), value: valueText(step.value) }));
}

export function valueFormFrom(value: Value): ValueForm {
  const blank = blankValueForm();
  switch (value.kind) {
    case 'fixed':
      return { ...blank, kind: 'fixed', fixed: String(value.value) };
    case 'perLevel': {
      const steps = stepsFromTable(value.values);
      return { ...blank, kind: 'perLevel', steps: steps.length === 0 ? [{ level: '1', value: '0' }] : stepForms(steps, String) };
    }
    case 'abilityModifier':
      return { ...blank, kind: 'abilityModifier', ability: value.ability, plus: text(value.plus), min: text(value.min) };
    case 'level':
      return { ...blank, kind: 'level', times: text(value.times), divide: value.divide ?? 1, roundUp: value.round === 'up', min: text(value.min) };
    case 'proficiencyBonus':
      return { ...blank, kind: 'proficiencyBonus', times: text(value.times), divide: value.divide ?? 1, roundUp: value.round === 'up' };
  }
}

export function whenFormOf(when: When | undefined): WhenForm {
  return when === undefined || when === 'always' ? '' : when;
}

export function whenOf(value: WhenForm): { when?: When } {
  return value === '' ? {} : { when: value };
}

// A line's or a state's, which proficiency and consciousness mean nothing to.
export function lineWhenOf(value: WhenForm): { when?: LineWhen } {
  return value === '' || value === 'notProficient' || value === 'conscious' ? {} : { when: value };
}

export function fieldOf<T>(field: string, result: FieldResult<T>, issues: Issues): T | undefined {
  if (result.ok) {
    return result.value;
  }
  issues[field] = result.issue;
  return undefined;
}

// Rows with neither a level nor a value are left out; at least one row is needed, each level once.
export function parseSteps<T>(rows: readonly StepForm[], prefix: string, parseValue: (text: string) => FieldResult<T>): Parsed<LevelStep<T>[]> {
  const issues: Issues = {};
  const steps: LevelStep<T>[] = [];
  rows.forEach((row, index) => {
    if (row.level.trim() === '' && row.value.trim() === '') {
      return;
    }
    const levelField = `${prefix}.${String(index)}.level`;
    const level = fieldOf(levelField, parseNumberField(row.level, FEATURE_LEVEL), issues);
    if (level !== undefined && steps.some((step) => step.level === level)) {
      issues[levelField] = { kind: 'duplicate' };
    }
    const value = fieldOf(`${prefix}.${String(index)}.value`, parseValue(row.value), issues);
    if (level !== undefined && value !== undefined) {
      steps.push({ level, value });
    }
  });
  if (Object.keys(issues).length === 0 && steps.length === 0) {
    issues[prefix] = { kind: 'noSteps' };
  }
  return Object.keys(issues).length > 0 ? { ok: false, issues } : { ok: true, value: steps };
}

export const optionalNumber = (textValue: string, range: { min: number; max: number }) => parseOptionalNumberField(textValue, range);

function optionalBonus(textValue: string, range: { min: number; max: number }): FieldResult<number | null> {
  return textValue.trim() === '' ? { ok: true, value: null } : parseBonusField(textValue, range);
}

export function rule(field: string, which: EffectRule, issues: Issues): void {
  issues[field] = { kind: 'effectRule', rule: which };
}

export function withOptional<K extends string, V>(key: K, value: V | null | undefined): Partial<Record<K, V>> {
  return value === null || value === undefined ? {} : ({ [key]: value } as Partial<Record<K, V>>);
}

function scaling(form: ValueForm, prefix: string, timesRange: { min: number; max: number }, issues: Issues) {
  const times = fieldOf(`${prefix}.times`, optionalNumber(form.times, timesRange), issues);
  return {
    ...withOptional('times', times),
    ...(form.divide === 1 ? {} : { divide: form.divide }),
    ...(form.divide !== 1 && form.roundUp ? { round: 'up' as const } : {}),
  };
}

export function parseValueForm(form: ValueForm, prefix: string): Parsed<Value> {
  const issues: Issues = {};
  let value: Value | undefined;
  switch (form.kind) {
    case 'fixed': {
      const fixed = fieldOf(`${prefix}.fixed`, parseNumberField(form.fixed, EFFECT_LIMITS.value), issues);
      value = fixed === undefined ? undefined : { kind: 'fixed', value: fixed };
      break;
    }
    case 'perLevel': {
      const steps = parseSteps(form.steps, `${prefix}.steps`, (cell) => parseNumberField(cell, EFFECT_LIMITS.value));
      if (!steps.ok) {
        return steps;
      }
      value = { kind: 'perLevel', values: tableFromSteps(steps.value) };
      break;
    }
    case 'abilityModifier': {
      const plus = fieldOf(`${prefix}.plus`, optionalBonus(form.plus, EFFECT_LIMITS.plus), issues);
      const min = fieldOf(`${prefix}.min`, optionalNumber(form.min, EFFECT_LIMITS.valueMin), issues);
      value = { kind: 'abilityModifier', ability: form.ability, ...withOptional('plus', plus), ...withOptional('min', min) };
      break;
    }
    case 'level': {
      const scaled = scaling(form, prefix, EFFECT_LIMITS.levelTimes, issues);
      const min = fieldOf(`${prefix}.min`, optionalNumber(form.min, EFFECT_LIMITS.valueMin), issues);
      value = { kind: 'level', ...scaled, ...withOptional('min', min) };
      break;
    }
    case 'proficiencyBonus': {
      const { divide, ...scaled } = scaling(form, prefix, EFFECT_LIMITS.proficiencyTimes, issues);
      if (divide === 3) {
        issues[`${prefix}.divide`] = { kind: 'range', min: 1, max: 2 };
      }
      value = { kind: 'proficiencyBonus', ...scaled, ...(divide === 2 ? { divide } : {}) };
      break;
    }
  }
  return Object.keys(issues).length > 0 || value === undefined ? { ok: false, issues } : { ok: true, value };
}

// A value's own issues join the form's; undefined when it has any.
export function valueInto(form: ValueForm, prefix: string, issues: Issues): Value | undefined {
  const parsed = parseValueForm(form, prefix);
  if (!parsed.ok) {
    Object.assign(issues, parsed.issues);
    return undefined;
  }
  return parsed.value;
}

// A recovery's issues under `prefix`, by the recovery form's own fields.
export function recoveryInto(form: RecoveryForm, prefix: string, issues: Issues): Recovery | undefined {
  const recovery = parseRecoveryForm(form);
  if (recovery.ok) {
    return recovery.recovery;
  }
  for (const field of RECOVERY_FORM_TEXT_FIELDS) {
    const issue = recovery.issues[field];
    if (issue !== undefined) {
      issues[`${prefix}.${field}`] = issue;
    }
  }
  return undefined;
}

export function picked(field: string, slug: string | null, issues: Issues): string | undefined {
  if (slug === null) {
    issues[field] = { kind: 'notPicked' };
    return undefined;
  }
  return slug;
}

export function requiredText(textValue: string, maxLength: number): FieldResult<string> {
  const value = plainLine(textValue);
  if (value === '') {
    return { ok: false, issue: { kind: 'noText' } };
  }
  return value.length > maxLength ? { ok: false, issue: { kind: 'tooLong', max: maxLength } } : { ok: true, value };
}

export function optionalText(textValue: string, maxLength: number): FieldResult<string | null> {
  return plainLine(textValue) === '' ? { ok: true, value: null } : requiredText(textValue, maxLength);
}

export const name = (textValue: string) => requiredText(textValue, PACK_LIMITS.nameMaxLength);
export const shortText = (textValue: string) => requiredText(textValue, PACK_LIMITS.shortTextMaxLength);

export function stepFields<P extends string>(prefix: P, rows: readonly StepForm[]): StepFields<P>[] {
  return [prefix, ...rows.flatMap((_, index) => [`${prefix}.${String(index)}.level` as const, `${prefix}.${String(index)}.value` as const])];
}

export function valueFields<P extends string>(form: ValueForm, prefix: P): ValueFields<P>[] {
  return [`${prefix}.fixed`, ...stepFields(`${prefix}.steps`, form.steps), `${prefix}.plus`, `${prefix}.times`, `${prefix}.divide`, `${prefix}.min`];
}
