import { randomDie } from '@/platform/random/randomDie';
import { rollOutcome, type RollLabel, type RollOutcome, type RollPart } from '@/rules/dice';
import { timesOutcome } from '@/rules/otherRolls';
import { addToHistory, type HistoryEntry } from './rollHistory';

// Every roll the app shows is decided here first and drawn afterwards.
export function performRoll(
  parts: readonly RollPart[],
  label: RollLabel | null,
  options: { critical: boolean },
): HistoryEntry {
  return addToHistory(label, rollOutcome(parts, randomDie, options));
}

// A roll whose label tells how it fell, such as an attack's critical hit.
export function performLabelledRoll(parts: readonly RollPart[], labelOf: (outcome: RollOutcome) => RollLabel): HistoryEntry {
  const outcome = rollOutcome(parts, randomDie, { critical: false });
  return addToHistory(labelOf(outcome), outcome);
}

// A roll whose outcome a rule changes once the dice fall, such as Durable's minimum on each Hit Die.
export function performAdjustedRoll(
  parts: readonly RollPart[],
  adjust: (outcome: RollOutcome) => { label: RollLabel; outcome: RollOutcome },
): HistoryEntry {
  const adjusted = adjust(rollOutcome(parts, randomDie, { critical: false }));
  return addToHistory(adjusted.label, adjusted.outcome);
}

// Starting gold: the total is the dice times the label's number.
export function performTimesRoll(parts: readonly RollPart[], label: Extract<RollLabel, { kind: 'startingGold' }>): HistoryEntry {
  return performAdjustedRoll(parts, (outcome) => ({ label, outcome: timesOutcome(outcome, label.times) }));
}
