import { MAX_LEVEL } from '@/rules/level';
import type { Range } from '../character';
import { parseNumberField, type FieldIssue } from '../characterInput';
import { stepsFromTable, tableFromSteps, type LevelStep } from '../levelSteps';
import { FEATURE_LEVEL } from '../packSchema';

export interface LevelStepForm {
  level: string;
  value: string;
}

export const LEVEL_STEPS_MAX = MAX_LEVEL;
export const KNOWN_COUNT: Range = { min: 0, max: 99 };

// A table of only zeros keeps one row, so it reads back as a table.
export function stepFormsFrom(table: readonly number[] | null): LevelStepForm[] {
  if (table === null) {
    return [];
  }
  const steps = stepsFromTable(table);
  return steps.length === 0 ? [{ level: '1', value: '0' }] : steps.map((step) => ({ level: String(step.level), value: String(step.value) }));
}

export function blankLevelStep(): LevelStepForm {
  return { level: '', value: '' };
}

type StepField<P extends string> = `${P}.${string}.level` | `${P}.${string}.value`;

type LevelStepsResult<P extends string> =
  | { ok: true; table: number[] | null }
  | { ok: false; issues: Partial<Record<StepField<P>, FieldIssue>> };

// Empty rows are left out; no steps, or only zeros, is no table.
export function parseLevelSteps<P extends string>(rows: readonly LevelStepForm[], prefix: P): LevelStepsResult<P> {
  const issues: Partial<Record<StepField<P>, FieldIssue>> = {};
  const steps: LevelStep[] = [];
  rows.forEach((row, index) => {
    if (row.level.trim() === '' && row.value.trim() === '') {
      return;
    }
    const levelField: StepField<P> = `${prefix}.${String(index)}.level`;
    const valueField: StepField<P> = `${prefix}.${String(index)}.value`;
    const level = parseNumberField(row.level, FEATURE_LEVEL);
    const value = parseNumberField(row.value, KNOWN_COUNT);
    if (!level.ok) {
      issues[levelField] = level.issue;
    } else if (steps.some((step) => step.level === level.value)) {
      issues[levelField] = { kind: 'duplicate' };
    }
    if (!value.ok) {
      issues[valueField] = value.issue;
    }
    if (level.ok && value.ok) {
      steps.push({ level: level.value, value: value.value });
    }
  });
  if (Object.keys(issues).length > 0) {
    return { ok: false, issues };
  }
  const table = tableFromSteps(steps);
  return { ok: true, table: table.every((value) => value === 0) ? null : table };
}
