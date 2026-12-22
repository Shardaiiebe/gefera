import type { Character } from '@/domain/character';
import type { PlayResult } from '@/domain/play';
import { spendCosts } from './resources';
import { expendSlot, slotRefOf, type SlotSpent } from './spellcasting';

// One use of a line spends every cost and its slot at once, or nothing when one of them is short.
export function spendLine(
  character: Character,
  costs: readonly { id: string; amount: number }[],
  slot: SlotSpent | null,
): PlayResult<'notEnough' | 'invalidAmount' | 'noSlotLeft'> {
  const spent = spendCosts(character, costs);
  return !spent.ok || slot === null ? spent : expendSlot(spent.character, slotRefOf(slot));
}
