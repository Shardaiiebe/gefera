import { describe, expect, it } from 'vitest';
import { deathSaveRoll } from './deathSaves';
import { rollOutcome, type RandomDie } from './dice';
import {
  deathSavePlan,
  hitDiceOutcome,
  hitDicePlan,
  hitDieMinimum,
  hitPointsAfterRolls,
  levelHitPointsPlan,
  regainRollPlan,
  rolledHitPoints,
  startingGoldPlan,
  timesOutcome,
  withoutRoll,
} from './otherRolls';

function dice(...values: number[]): RandomDie {
  let index = 0;
  return () => values[index++] ?? 1;
}

describe('deathSavePlan', () => {
  it('rolls a lone d20 with the bonuses to every save in the picked mode', () => {
    expect(deathSavePlan('advantage', 0)).toEqual({
      label: { kind: 'deathSave' },
      parts: [{ spec: { dice: [{ sides: 20, count: 1 }], modifier: 0, mode: 'advantage' }, type: null }],
    });
    expect(deathSavePlan('none', 3).parts[0]?.spec.modifier).toBe(3);
  });

  it('counts the total, so a Cloak of Protection +1 makes a 9 on the die a success, but a 1 and a 20 go by the die', () => {
    const roll = (value: number) => {
      const outcome = rollOutcome(deathSavePlan('none', 1).parts, dice(value), { critical: false });
      return deathSaveRoll(outcome.total, outcome.natural);
    };
    expect([roll(8), roll(9), roll(10), roll(1), roll(20)]).toEqual(['failure', 'success', 'success', 'twoFailures', 'oneHitPoint']);
    const plain = rollOutcome(deathSavePlan('none', 0).parts, dice(8), { critical: false });
    expect(deathSaveRoll(plain.total, plain.natural)).toBe('failure');
  });
});

describe('hitDicePlan', () => {
  it('rolls the chosen number of the die and adds the Constitution modifier per die', () => {
    expect(hitDicePlan('d8', 3, 2)).toEqual({
      label: { kind: 'hitDice' },
      parts: [{ spec: { dice: [{ sides: 8, count: 3 }], modifier: 6, mode: 'none' }, type: null }],
    });
    const outcome = rollOutcome(hitDicePlan('d10', 2, -1).parts, dice(1, 7), { critical: false });
    expect(outcome.total).toBe(6);
  });
});

describe('hitDieMinimum', () => {
  it('is twice the Constitution modifier, and at least 2', () => {
    expect([-2, -1, 0, 1, 2, 3, 5].map(hitDieMinimum)).toEqual([2, 2, 2, 2, 4, 6, 10]);
  });
});

describe('hitDiceOutcome', () => {
  const rolled = (die: Parameters<typeof hitDicePlan>[0], con: number, values: number[], from: string | null) =>
    hitDiceOutcome(rollOutcome(hitDicePlan(die, values.length, con).parts, dice(...values), { critical: false }), con, from);

  it('raises each die plus the Constitution modifier to the minimum and names the dice it raised', () => {
    // Constitution +3: a 1 gives 4, raised to 6; a 5 gives 8.
    const { label, outcome } = rolled('d8', 3, [1, 5], 'Hardy');
    expect(label).toEqual({ kind: 'hitDice', minimum: { name: 'Hardy', value: 6, raised: 1 } });
    expect(outcome.total).toBe(14);
    expect(outcome.parts[0]?.result.total).toBe(14);
    expect(outcome.parts[0]?.result.dice.map((die) => die.value)).toEqual([1, 5]);
  });

  it('still gives at least 2 a die with a negative Constitution modifier', () => {
    // Constitution -1: a 1 gives 0 and a 2 gives 1, both raised to 2; a 6 gives 5.
    const { label, outcome } = rolled('d6', -1, [1, 2, 6], 'Hardy');
    expect(label).toEqual({ kind: 'hitDice', minimum: { name: 'Hardy', value: 2, raised: 2 } });
    expect(outcome.total).toBe(9);
    expect(rolled('d6', -1, [1, 2, 6], null).outcome.total).toBe(6);
  });

  it('leaves the roll as it fell when no die is below the minimum, or without the feat', () => {
    const high = rolled('d10', 1, [4, 9], 'Hardy');
    expect(high.label).toEqual({ kind: 'hitDice' });
    expect(high.outcome.total).toBe(15);
    const plain = rolled('d8', 2, [1, 1], null);
    expect(plain.label).toEqual({ kind: 'hitDice' });
    expect(plain.outcome.total).toBe(6);
  });
});

describe('rolledHitPoints', () => {
  it('adds the newest roll of each die size', () => {
    expect(rolledHitPoints({})).toBe(0);
    expect(rolledHitPoints({ d8: 12 })).toBe(12);
    expect(rolledHitPoints({ d8: 12, d10: 7 })).toBe(19);
  });

  it('never goes below 0 with a low Constitution', () => {
    expect(rolledHitPoints({ d6: -1 })).toBe(0);
    expect(rolledHitPoints({ d6: -1, d8: 4 })).toBe(3);
  });
});

describe('withoutRoll', () => {
  it('drops the roll of one die size and keeps the others', () => {
    expect(withoutRoll({ d8: 12, d10: 7 }, 'd8')).toEqual({ d10: 7 });
    expect(withoutRoll({ d10: 7 }, 'd8')).toEqual({ d10: 7 });
  });
});

describe('hitPointsAfterRolls', () => {
  it('fills an empty field with the rolled total', () => {
    expect(hitPointsAfterRolls('', {}, { d8: 12 })).toBe('12');
    expect(hitPointsAfterRolls(' ', { d8: 12 }, { d8: 12, d10: 7 })).toBe('19');
  });

  it('adds a later roll to the earlier one, and a new roll of a die replaces its last one', () => {
    expect(hitPointsAfterRolls('12', { d8: 12 }, { d8: 12, d10: 7 })).toBe('19');
    expect(hitPointsAfterRolls('19', { d8: 12, d10: 7 }, { d8: 5, d10: 7 })).toBe('12');
  });

  it('keeps an amount typed in on top of the rolls', () => {
    expect(hitPointsAfterRolls('15', { d8: 12 }, { d8: 12, d10: 7 })).toBe('22');
    expect(hitPointsAfterRolls('4', {}, { d8: 12 })).toBe('16');
  });

  it('takes back the roll of a die whose count was edited after it', () => {
    const rolled = { d8: 12, d10: 7 };
    expect(hitPointsAfterRolls('19', rolled, withoutRoll(rolled, 'd8'))).toBe('7');
    expect(hitPointsAfterRolls('22', rolled, withoutRoll(rolled, 'd8'))).toBe('10');
    expect(hitPointsAfterRolls('', rolled, withoutRoll(rolled, 'd8'))).toBe('7');
  });

  it('leaves the field alone when the rolled total stays the same', () => {
    expect(hitPointsAfterRolls('', { d8: 12 }, { d8: 12 })).toBe('');
    expect(hitPointsAfterRolls('9', { d6: -1 }, {})).toBe('9');
  });

  it('never goes below 0 and replaces text that is not a number', () => {
    expect(hitPointsAfterRolls('3', { d8: 12 }, {})).toBe('0');
    expect(hitPointsAfterRolls('abc', { d8: 12 }, { d8: 12, d10: 7 })).toBe('19');
  });
});

describe('levelHitPointsPlan', () => {
  it("rolls the class's hit die alone, as the field takes the die's roll", () => {
    expect(levelHitPointsPlan('d12')).toEqual({
      label: { kind: 'hitPoints' },
      parts: [{ spec: { dice: [{ sides: 12, count: 1 }], modifier: 0, mode: 'none' }, type: null }],
    });
  });
});

describe('regainRollPlan', () => {
  it("rolls Spark Gamble's d4 under the line's name", () => {
    const rolled = regainRollPlan('Spark Gamble', 4);
    expect(rolled).toEqual({
      label: { kind: 'regain', name: 'Spark Gamble' },
      parts: [{ spec: { dice: [{ sides: 4, count: 1 }], modifier: 0, mode: 'none' }, type: null }],
    });
    expect(rollOutcome(rolled.parts, dice(4), { critical: false }).total).toBe(4);
  });
});

describe('startingGoldPlan', () => {
  it('reads the dice and keeps the multiplier in the label', () => {
    expect(startingGoldPlan({ dice: '5d4', times: 10 })).toEqual({
      label: { kind: 'startingGold', times: 10 },
      parts: [{ spec: { dice: [{ sides: 4, count: 5 }], modifier: 0, mode: 'none' }, type: null }],
    });
    expect(startingGoldPlan({ dice: '5d4', times: 1 })?.label).toEqual({ kind: 'startingGold', times: 1 });
  });

  it('has nothing to roll for a flat amount or dice it cannot read', () => {
    expect(startingGoldPlan({ dice: '15', times: 1 })).toBeNull();
    expect(startingGoldPlan({ dice: '2d7', times: 10 })).toBeNull();
  });

  it('multiplies the total after the roll', () => {
    const gold = startingGoldPlan({ dice: '2d4', times: 10 });
    expect(gold).not.toBeNull();
    const outcome = rollOutcome(gold?.parts ?? [], dice(3, 4), { critical: false });
    expect(timesOutcome(outcome, 10)).toEqual({ ...outcome, total: 70 });
  });
});
