import type { LineHeal } from './derive';
import { diceText, groupText, type RollPart } from './dice';
import type { SlotSpent } from './spellcasting';

export function spentSlotLevel(slot: SlotSpent, pactLevel: number): number {
  return slot.kind === 'pact' ? pactLevel : slot.level;
}

// The dice one use rolls: the line's, times the spent slot's level with `perSlotLevel`. Null when they can't be read.
export function lineHealDice(heal: LineHeal, slotLevel: number | null): string | null {
  const parsed = diceText(heal.dice);
  const [group] = parsed?.dice ?? [];
  if (parsed === null || group === undefined || parsed.flat !== 0) {
    return null;
  }
  return groupText({ ...group, count: heal.perSlotLevel && slotLevel !== null ? group.count * slotLevel : group.count });
}

export function lineHealParts(heal: LineHeal, slotLevel: number | null): RollPart[] | null {
  const dice = lineHealDice(heal, slotLevel);
  const parsed = dice === null ? null : diceText(dice);
  return parsed === null ? null : [{ spec: { dice: parsed.dice, modifier: heal.flat, mode: 'none' }, type: null }];
}
