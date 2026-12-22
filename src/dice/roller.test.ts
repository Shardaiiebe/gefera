import { describe, expect, it } from 'vitest';
import { EMPTY_ROLL, type RollLabel, type RollOutcome } from '@/rules/dice';
import { performAdjustedRoll, performLabelledRoll, performRoll } from './roller';
import { readHistory } from './rollHistory';

describe('performRoll', () => {
  it('rolls the parts, adds the roll to the history and returns it', () => {
    const label: RollLabel = { kind: 'damage', name: 'Longsword', copy: null, count: null, part: null };
    const spec = { ...EMPTY_ROLL, dice: [{ sides: 8, count: 1 }], modifier: 3 };
    const entry = performRoll([{ spec, type: 'slashing' }], label, { critical: true });
    expect(readHistory()[0]).toBe(entry);
    expect(entry.label).toBe(label);
    expect(entry.outcome.critical).toBe(true);
    expect(entry.outcome.parts[0]?.result.dice).toHaveLength(2);
    expect(entry.outcome.total).toBeGreaterThanOrEqual(5);
    expect(entry.outcome.total).toBeLessThanOrEqual(19);
  });
});

describe('performLabelledRoll', () => {
  it('labels the roll from its outcome and adds it to the history', () => {
    const label: RollLabel = { kind: 'attack', name: 'Longsword', copy: null };
    const spec = { ...EMPTY_ROLL, dice: [{ sides: 20, count: 1 }], modifier: 5 };
    const received: RollOutcome[] = [];
    const entry = performLabelledRoll([{ spec, type: null }], (outcome) => {
      received.push(outcome);
      return label;
    });
    expect(received).toEqual([entry.outcome]);
    expect(received[0]).toBe(entry.outcome);
    expect(entry.label).toBe(label);
    expect(readHistory()[0]).toBe(entry);
  });
});

describe('performAdjustedRoll', () => {
  it('adds the label and outcome the rule makes of the rolled outcome to the history', () => {
    const label: RollLabel = { kind: 'hitDice', minimum: { name: 'Hardy', value: 6, raised: 1 } };
    const spec = { ...EMPTY_ROLL, dice: [{ sides: 8, count: 1 }], modifier: 2 };
    const received: RollOutcome[] = [];
    const entry = performAdjustedRoll([{ spec, type: null }], (outcome) => {
      received.push(outcome);
      return { label, outcome: { ...outcome, total: 99 } };
    });
    expect(received).toHaveLength(1);
    expect(received[0]?.total).toBeGreaterThanOrEqual(3);
    expect(received[0]?.total).toBeLessThanOrEqual(10);
    expect(entry.outcome).toEqual({ ...received[0], total: 99 });
    expect(entry.label).toBe(label);
    expect(readHistory()[0]).toBe(entry);
  });
});
