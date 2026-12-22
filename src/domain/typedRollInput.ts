import type { DiceGroup, RollPart } from '@/rules/dice';
import type { Range } from './character';
import { parseNumberField, type FieldResult } from './characterInput';

export interface TypedRoll {
  dice: DiceGroup[];
  range: Range;
  modifier: number;
}

export function typedRoll(parts: readonly RollPart[]): TypedRoll {
  const counts = new Map<number, number>();
  let modifier = 0;
  for (const { spec } of parts) {
    modifier += spec.modifier;
    for (const group of spec.dice) {
      counts.set(group.sides, (counts.get(group.sides) ?? 0) + group.count);
    }
  }
  const dice = [...counts].map(([sides, count]) => ({ sides, count })).sort((a, b) => a.sides - b.sides);
  return {
    dice,
    range: {
      min: dice.reduce((sum, group) => sum + group.count, 0),
      max: dice.reduce((sum, group) => sum + group.count * group.sides, 0),
    },
    modifier,
  };
}

export function typedRollTotal(text: string, roll: TypedRoll): FieldResult<number> {
  const parsed = parseNumberField(text, roll.range);
  return parsed.ok ? { ok: true, value: parsed.value + roll.modifier } : parsed;
}
