import type { TFunction } from 'i18next';
import type { GameIconKey } from '@/components/icons/gameIcons';
import { EXHAUSTION, withCondition, type Condition } from '@/rules/conditions';

export type ConditionChip = Condition | 'exhaustion';

export const EXHAUSTION_EXPLANATIONS = ['level1', 'level2', 'level3', 'level4', 'level5', 'level6'] as const;

export const EXHAUSTION_LEVELS: readonly number[] = Array.from(
  { length: EXHAUSTION.max - EXHAUSTION.min + 1 },
  (_, index) => EXHAUSTION.min + index,
);

export function conditionName(condition: Condition, t: TFunction): string {
  return t(`conditions.names.${condition}`);
}

function withDead(text: string, level: number, t: TFunction): string {
  return level === EXHAUSTION.max ? [text, t('conditions.dead')].join(t('conditions.separator')) : text;
}

export function exhaustionText(level: number, t: TFunction): string {
  return withDead(t('conditions.exhaustionLevel', { level }), level, t);
}

export function exhaustionOptionText(level: number, t: TFunction): string {
  return level === EXHAUSTION.min
    ? t('conditions.exhaustionNone')
    : withDead(t('conditions.exhaustionOption', { level }), level, t);
}

export function parseExhaustion(value: string): number | null {
  const level = Number(value);
  return value.trim() !== '' && EXHAUSTION_LEVELS.includes(level) ? level : null;
}

export function reminderText(saveDc: number, t: TFunction): string {
  return t('conditions.reminder', { dc: saveDc });
}

export function conditionChips(conditions: readonly Condition[], exhaustion: number): ConditionChip[] {
  return exhaustion > EXHAUSTION.min ? [...conditions, 'exhaustion'] : [...conditions];
}

export function chipName(chip: ConditionChip, exhaustion: number, t: TFunction): string {
  return chip === 'exhaustion' ? exhaustionText(exhaustion, t) : conditionName(chip, t);
}

export function chipIcon(chip: ConditionChip): GameIconKey {
  return `condition.${chip}`;
}

export function chipExplanation(chip: ConditionChip, exhaustion: number, t: TFunction): string {
  if (chip !== 'exhaustion') {
    return t(`conditions.explain.${chip}`);
  }
  const level = Math.min(Math.max(exhaustion, 1), EXHAUSTION.max);
  return t(`conditions.exhaustionExplain.${EXHAUSTION_EXPLANATIONS[level - 1] ?? 'level1'}`);
}

// A condition always goes whole; only exhaustion tells one level from all.
export type Removal = 'one' | 'all';

export interface ConditionsLeft {
  conditions: Condition[];
  exhaustion: number;
}

export function afterRemoval(conditions: readonly Condition[], exhaustion: number, removed: ConditionChip, removal: Removal): ConditionsLeft {
  if (removed !== 'exhaustion') {
    return { conditions: withCondition(conditions, removed, false), exhaustion };
  }
  return { conditions: [...conditions], exhaustion: removal === 'all' ? EXHAUSTION.min : Math.max(EXHAUSTION.min, exhaustion - 1) };
}

export function offersRemoveAll(chip: ConditionChip, exhaustion: number): boolean {
  return chip === 'exhaustion' && exhaustion > 1;
}

// Removing one level keeps the exhaustion chip until the last level goes.
export function focusAfterRemoval(conditions: readonly Condition[], exhaustion: number, removed: ConditionChip, removal: Removal): ConditionChip | null {
  if (removed === 'exhaustion' && removal === 'one' && exhaustion > 1) {
    return 'exhaustion';
  }
  const chips = conditionChips(conditions, exhaustion);
  const index = chips.indexOf(removed);
  if (index === -1) {
    return null;
  }
  return chips[index + 1] ?? chips[index - 1] ?? null;
}
