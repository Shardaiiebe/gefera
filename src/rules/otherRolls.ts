import { HIT_DICE, type HitDie } from '@/domain/play';
import { parseWholeNumber } from '@/domain/wholeNumber';
import { diceText, type DiceGroup, type RolledDie, type RollLabel, type RollMode, type RollOutcome, type RollPart } from './dice';
import { hitDieSize } from './hitPointsPerLevel';

// A roll outside the sheet's numbers: a death save, or one that fills a field the player can still edit.
export interface OtherRollPlan<L extends RollLabel = RollLabel> {
  label: L;
  parts: RollPart[];
}

function plan<L extends RollLabel>(label: L, dice: readonly DiceGroup[], modifier: number, mode: RollMode = 'none'): OtherRollPlan<L> {
  return { label, parts: [{ spec: { dice, modifier, mode }, type: null }] };
}

// A death save is a d20 with the bonuses to every save: it "isn't tied to any ability score" (SRD 5.1, Death Saving
// Throws).
export function deathSavePlan(mode: RollMode, bonus: number): OtherRollPlan {
  return plan({ kind: 'deathSave' }, [{ sides: 20, count: 1 }], bonus, mode);
}

type HitDiceLabel = Extract<RollLabel, { kind: 'hitDice' }>;

// SRD 5.1 Resting, Short Rest: "For each Hit Die spent in this way, the player rolls the die and adds the character's
// Constitution modifier to it."
export function hitDicePlan(die: HitDie, count: number, constitutionModifier: number): OtherRollPlan<HitDiceLabel> {
  return plan({ kind: 'hitDice' }, [{ sides: hitDieSize(die), count }], count * constitutionModifier);
}

// PHB p. 166, Durable: each Hit Die heals at least twice the Constitution modifier, and at least 2.
export function hitDieMinimum(constitutionModifier: number): number {
  return Math.max(2, 2 * constitutionModifier);
}

// The hit dice roll with the minimum of the feat named `minimumFrom`, if any: each die plus the Constitution modifier
// counts at least the minimum, and the label says how many dice it raised.
export function hitDiceOutcome(
  outcome: RollOutcome,
  constitutionModifier: number,
  minimumFrom: string | null,
): { label: HitDiceLabel; outcome: RollOutcome } {
  if (minimumFrom === null) {
    return { label: { kind: 'hitDice' }, outcome };
  }
  const minimum = hitDieMinimum(constitutionModifier);
  const shortOf = (die: RolledDie) => Math.max(0, minimum - (die.value + constitutionModifier));
  const parts = outcome.parts.map((part) => {
    const added = part.result.dice.reduce((sum, die) => sum + shortOf(die), 0);
    return { ...part, result: { ...part.result, total: part.result.total + added } };
  });
  const raised = outcome.parts.reduce((count, part) => count + part.result.dice.filter((die) => shortOf(die) > 0).length, 0);
  if (raised === 0) {
    return { label: { kind: 'hitDice' }, outcome };
  }
  return {
    label: { kind: 'hitDice', minimum: { name: minimumFrom, value: minimum, raised } },
    outcome: { ...outcome, parts, total: parts.reduce((sum, part) => sum + part.result.total, 0) },
  };
}

export type RolledHitDice = Readonly<Partial<Record<HitDie, number>>>;

// The short rest's HP field: the newest roll of each die size added up. The field takes no amount below 0.
export function rolledHitPoints(rolled: RolledHitDice): number {
  return Math.max(0, HIT_DICE.reduce((sum, die) => sum + (rolled[die] ?? 0), 0));
}

export function withoutRoll(rolled: RolledHitDice, die: HitDie): RolledHitDice {
  const kept: Partial<Record<HitDie, number>> = {};
  for (const each of HIT_DICE) {
    const total = rolled[each];
    if (each !== die && total !== undefined) {
      kept[each] = total;
    }
  }
  return kept;
}

// The HP field once the rolls change: only the change in their total is applied, so an amount typed in, such as Song
// of Rest, stays. A field without a number takes the rolled total.
export function hitPointsAfterRolls(field: string, before: RolledHitDice, after: RolledHitDice): string {
  const change = rolledHitPoints(after) - rolledHitPoints(before);
  if (change === 0) {
    return field;
  }
  const typed = parseWholeNumber(field, 0, Number.MAX_SAFE_INTEGER);
  return String(typed.ok ? Math.max(0, typed.value + change) : rolledHitPoints(after));
}

// The level-up's roll is the die alone: the Constitution modifier is added with every level's hit points.
export function levelHitPointsPlan(die: HitDie): OtherRollPlan {
  return plan({ kind: 'hitPoints' }, [{ sides: hitDieSize(die), count: 1 }], 0);
}

// The die a regain rolls for its highest slot level, Bolstering Magic's d3.
export function regainRollPlan(name: string, sides: number): OtherRollPlan {
  return plan({ kind: 'regain', name }, [{ sides, count: 1 }], 0);
}

type StartingGoldLabel = Extract<RollLabel, { kind: 'startingGold' }>;

// The class's starting wealth, "5d4 × 10 gp": its dice, multiplied after the roll. Nothing to roll for a flat amount
// or dice the app can't read.
export function startingGoldPlan(gold: { dice: string; times: number }): OtherRollPlan<StartingGoldLabel> | null {
  const parsed = diceText(gold.dice);
  if (parsed === null || parsed.dice.length === 0) {
    return null;
  }
  return plan({ kind: 'startingGold', times: gold.times }, parsed.dice, parsed.flat);
}

export function timesOutcome(outcome: RollOutcome, times: number): RollOutcome {
  return { ...outcome, total: outcome.total * times };
}
