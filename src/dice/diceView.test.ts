import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n/i18n';
import { addDie, changeModifier, EMPTY_ROLL, rollDice, setMode, type RandomDie, type RollSpec } from '@/rules/dice';
import { chipAfterRemoval, criticalApplies, dieText, modifierPartText, rollLabel, valueGroups } from './diceView';

const t = i18n.t;

function build(...sides: number[]): RollSpec {
  return sides.reduce(addDie, EMPTY_ROLL);
}

function fixed(values: readonly number[]): RandomDie {
  const queue = [...values];
  return () => queue.shift() ?? 1;
}

describe('dieText', () => {
  it('names a die', () => {
    expect(dieText(100, t)).toBe('d100');
  });
});

describe('rollLabel', () => {
  it('is the roll text, with the mode when there is one', () => {
    expect(rollLabel(changeModifier(build(6, 6, 8), 1), t)).toBe('2d6 + 1d8 + 1');
    expect(rollLabel({ ...setMode(build(20), 'advantage'), modifier: 2 }, t)).toBe('1d20 + 2 · Advantage');
    expect(rollLabel(setMode(build(20), 'disadvantage'), t)).toBe('1d20 · Disadvantage');
  });
});

describe('valueGroups', () => {
  it('groups the rolled dice by kind in order', () => {
    const result = rollDice(build(6, 6, 8), fixed([3, 5, 2]));
    expect(valueGroups(result).map((group) => [group.sides, group.dice.map((die) => die.value)])).toEqual([
      [6, [3, 5]],
      [8, [2]],
    ]);
  });
});

describe('criticalApplies', () => {
  it('is off with nothing built', () => {
    expect(criticalApplies(EMPTY_ROLL)).toBe(false);
    expect(criticalApplies(changeModifier(EMPTY_ROLL, 1))).toBe(false);
  });

  it('is off for a lone d20, with or without a modifier', () => {
    expect(criticalApplies(build(20))).toBe(false);
    expect(criticalApplies(changeModifier(build(20), 1))).toBe(false);
  });

  it('is on for 2d20 and for a d20 with other dice', () => {
    expect(criticalApplies(build(20, 20))).toBe(true);
    expect(criticalApplies(build(20, 6))).toBe(true);
  });
});

describe('modifierPartText', () => {
  it('signs the modifier', () => {
    expect(modifierPartText(2, t)).toBe('Modifier +2');
    expect(modifierPartText(-1, t)).toBe('Modifier -1');
  });
});

describe('chipAfterRemoval', () => {
  it('stays on the same kind while some are left', () => {
    expect(chipAfterRemoval(build(6, 6, 8), 6)).toBe(6);
  });

  it('moves to the next kind, else the previous one', () => {
    expect(chipAfterRemoval(build(4, 6, 8), 6)).toBe(8);
    expect(chipAfterRemoval(build(4, 6, 8), 8)).toBe(6);
  });

  it('gives none when the last die goes or the kind is not in the roll', () => {
    expect(chipAfterRemoval(build(20), 20)).toBeNull();
    expect(chipAfterRemoval(build(6), 8)).toBeNull();
  });
});
