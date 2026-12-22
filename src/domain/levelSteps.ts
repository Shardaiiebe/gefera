import { MAX_LEVEL } from '@/rules/level';

// From `level` on the value is `value`, until the next step.
export interface LevelStep<T = number> {
  level: number;
  value: T;
}

// The value at each level from 1 to 20: the last step at or below it, `before` ahead of the first (0 by default).
export function tableFromSteps(steps: readonly LevelStep[]): number[];
export function tableFromSteps<T>(steps: readonly LevelStep<T>[], before: T): T[];
export function tableFromSteps<T>(steps: readonly LevelStep<T | number>[], before: T | number = 0): (T | number)[] {
  const sorted = [...steps].sort((a, b) => a.level - b.level);
  return Array.from({ length: MAX_LEVEL }, (_, index) => sorted.filter((step) => step.level <= index + 1).at(-1)?.value ?? before);
}

// Only the levels where the value changes; a table's last value repeats, so a shorter table works too.
export function stepsFromTable(table: readonly number[]): LevelStep[];
export function stepsFromTable<T>(table: readonly T[], before: T): LevelStep<T>[];
export function stepsFromTable<T>(table: readonly (T | number)[], before: T | number = 0): LevelStep<T | number>[] {
  return table.flatMap((value, index) => (value !== (index === 0 ? before : table[index - 1]) ? [{ level: index + 1, value }] : []));
}
