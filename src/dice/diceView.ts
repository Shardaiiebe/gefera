import type { TFunction } from 'i18next';
import {
  advantageApplies,
  diceCount,
  hasDice,
  modifierText,
  rollText,
  type RolledDie,
  type RollResult,
  type RollSpec,
} from '@/rules/dice';

export interface ValueGroup {
  sides: number;
  dice: readonly RolledDie[];
}

export function dieText(sides: number, t: TFunction): string {
  return t('dice.die', { sides });
}

export function rollLabel(spec: RollSpec, t: TFunction): string {
  const roll = rollText(spec);
  return spec.mode === 'none' ? roll : t('dice.withMode', { roll, mode: t(`dice.modes.${spec.mode}`) });
}

export function valueGroups(result: RollResult): ValueGroup[] {
  const groups: ValueGroup[] = [];
  for (const die of result.dice) {
    const last = groups.at(-1);
    if (last?.sides === die.sides) {
      groups[groups.length - 1] = { sides: die.sides, dice: [...last.dice, die] };
    } else {
      groups.push({ sides: die.sides, dice: [die] });
    }
  }
  return groups;
}

// A critical doubles the dice of any roll but a lone d20.
export function criticalApplies(spec: RollSpec): boolean {
  return hasDice(spec) && !advantageApplies(spec);
}

export function modifierPartText(modifier: number, t: TFunction): string {
  return t('dice.modifierPart', { value: modifierText(modifier) });
}

// The chip that holds focus after one die is taken off: the same kind while some are left, else the next or the
// previous kind, else none (focus then goes to that die's add button).
export function chipAfterRemoval(before: RollSpec, sides: number): number | null {
  if (diceCount(before, sides) > 1) {
    return sides;
  }
  const index = before.dice.findIndex((group) => group.sides === sides);
  if (index === -1) {
    return null;
  }
  return before.dice[index + 1]?.sides ?? before.dice[index - 1]?.sides ?? null;
}
