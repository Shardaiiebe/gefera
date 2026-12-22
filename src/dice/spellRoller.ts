import { randomDie } from '@/platform/random/randomDie';
import { rollOutcome, type RollLabel, type RollOutcome, type RollPart } from '@/rules/dice';
import { addToHistory, type HistoryEntry } from './rollHistory';

// Darts that share one roll, decided first like performRoll: `finish` builds every dart from the one dart rolled.
// `rolled` holds only the dice that were rolled, to be thrown once.
export function performCopiesRoll(
  parts: readonly RollPart[],
  label: RollLabel,
  finish: (outcome: RollOutcome) => RollOutcome,
): { entry: HistoryEntry; rolled: RollOutcome } {
  const rolled = rollOutcome(parts, randomDie, { critical: false });
  return { entry: addToHistory(label, finish(rolled)), rolled };
}
