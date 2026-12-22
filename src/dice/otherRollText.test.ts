import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n/i18n';
import { rollOutcome, type RandomDie } from '@/rules/dice';
import { hitDiceOutcome, hitDicePlan, startingGoldPlan, timesOutcome } from '@/rules/otherRolls';
import { deathSaveText, rolledLine } from './otherRollText';

const t = i18n.t;

function fixed(values: readonly number[]): RandomDie {
  const queue = [...values];
  return () => queue.shift() ?? 1;
}

describe('rolledLine', () => {
  it('shows the total, each die and the modifier', () => {
    const plan = hitDicePlan('d8', 2, 2);
    const outcome = rollOutcome(plan.parts, fixed([5, 3]), { critical: false });
    expect(rolledLine(plan.label, outcome, t)).toBe('Rolled 12 · d8: 5, 3 · Modifier +4');
  });

  it('names the dice a feat raised to its minimum', () => {
    // Constitution +3, so a minimum of 6 a die: a 1 gives 4, raised to 6, and a 5 gives 8.
    const plan = hitDicePlan('d8', 2, 3);
    const one = hitDiceOutcome(rollOutcome(plan.parts, fixed([1, 5]), { critical: false }), 3, 'Hardy');
    expect(rolledLine(one.label, one.outcome, t)).toBe('Rolled 14 · d8: 1, 5 · Modifier +6 · Hardy minimum 6 on 1 die');
    const two = hitDiceOutcome(rollOutcome(plan.parts, fixed([1, 1]), { critical: false }), 3, 'Hardy');
    expect(rolledLine(two.label, two.outcome, t)).toBe('Rolled 12 · d8: 1, 1 · Modifier +6 · Hardy minimum 6 on 2 dice');
  });

  it('shows the multiplied total of starting gold and what the dice were multiplied by', () => {
    const gold = startingGoldPlan({ dice: '3d4', times: 10 });
    const outcome = timesOutcome(rollOutcome(gold?.parts ?? [], fixed([1, 2, 4]), { critical: false }), 10);
    expect(rolledLine(gold?.label ?? null, outcome, t)).toBe('Rolled 70 · d4: 1, 2, 4 · × 10');
  });

  it('leaves out a multiplier of 1', () => {
    const gold = startingGoldPlan({ dice: '4d4', times: 1 });
    const outcome = timesOutcome(rollOutcome(gold?.parts ?? [], fixed([1, 2, 4, 3]), { critical: false }), 1);
    expect(rolledLine(gold?.label ?? null, outcome, t)).toBe('Rolled 10 · d4: 1, 2, 4, 3');
  });
});

describe('deathSaveText', () => {
  it('says what the roll marked and the count after it', () => {
    expect(deathSaveText('success', { successes: 2, failures: 1 }, t)).toBe('Success, 2 of 3.');
    expect(deathSaveText('failure', { successes: 0, failures: 1 }, t)).toBe('Failure, 1 of 3.');
    expect(deathSaveText('twoFailures', { successes: 1, failures: 2 }, t)).toBe('Two failures, 2 of 3.');
  });

  it('adds stable or dead at three', () => {
    expect(deathSaveText('success', { successes: 3, failures: 2 }, t)).toBe('Success, 3 of 3. Stable.');
    expect(deathSaveText('twoFailures', { successes: 0, failures: 3 }, t)).toBe('Two failures, 3 of 3. Dead.');
  });

  it('says a natural 20 brought the character back', () => {
    expect(deathSaveText('oneHitPoint', { successes: 0, failures: 0 }, t)).toBe('Back to 1 hit point.');
  });
});
