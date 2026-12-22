import { describe, expect, it } from 'vitest';
import {
  addDie,
  advantageApplies,
  canAddDie,
  canChangeModifier,
  changeModifier,
  DICE,
  diceCount,
  diceText,
  doubleDice,
  EMPTY_ROLL,
  hasDice,
  modifierText,
  removeDie,
  rollDice,
  ROLL_LIMITS,
  rollOutcome,
  rollText,
  setMode,
  withBy,
  type RandomDie,
  type RollPart,
  type RollSpec,
} from './dice';

function build(...sides: number[]): RollSpec {
  return sides.reduce(addDie, EMPTY_ROLL);
}

function fakeRandom(values: readonly number[]): { random: RandomDie; asked: number[] } {
  const queue = [...values];
  const asked: number[] = [];
  return {
    asked,
    random: (sides) => {
      asked.push(sides);
      const value = queue.shift();
      if (value === undefined) {
        throw new Error('The fake random source ran out.');
      }
      return value;
    },
  };
}

describe('DICE', () => {
  it('offers d4 to d20 and d100', () => {
    expect(DICE).toEqual([4, 6, 8, 10, 12, 20, 100]);
  });
});

describe('addDie and removeDie', () => {
  it('keeps the groups in die size order whatever the tap order', () => {
    const spec = build(8, 6, 6, 100, 6, 4);
    expect(spec.dice).toEqual([
      { sides: 4, count: 1 },
      { sides: 6, count: 3 },
      { sides: 8, count: 1 },
      { sides: 100, count: 1 },
    ]);
  });

  it('takes one die off and drops an empty group', () => {
    const spec = removeDie(removeDie(build(6, 6, 8), 6), 8);
    expect(spec.dice).toEqual([{ sides: 6, count: 1 }]);
    expect(removeDie(spec, 6)).toEqual(EMPTY_ROLL);
  });

  it('leaves a roll without that die alone', () => {
    const spec = build(6);
    expect(removeDie(spec, 20)).toBe(spec);
  });

  it(`stops at ${String(ROLL_LIMITS.maxDicePerKind)} dice of one kind`, () => {
    const full = build(...Array.from({ length: ROLL_LIMITS.maxDicePerKind }, () => 6));
    expect(diceCount(full, 6)).toBe(ROLL_LIMITS.maxDicePerKind);
    expect(canAddDie(full, 6)).toBe(false);
    expect(addDie(full, 6)).toBe(full);
    expect(canAddDie(full, 8)).toBe(true);
  });

  it('knows when there are dice to roll', () => {
    expect(hasDice(EMPTY_ROLL)).toBe(false);
    expect(hasDice(changeModifier(EMPTY_ROLL, 1))).toBe(false);
    expect(hasDice(build(4))).toBe(true);
  });
});

describe('changeModifier', () => {
  it('steps by one', () => {
    expect(changeModifier(changeModifier(EMPTY_ROLL, 1), 1).modifier).toBe(2);
    expect(changeModifier(EMPTY_ROLL, -1).modifier).toBe(-1);
  });

  it(`stays between -${String(ROLL_LIMITS.maxModifier)} and +${String(ROLL_LIMITS.maxModifier)}`, () => {
    const top = { ...EMPTY_ROLL, modifier: ROLL_LIMITS.maxModifier };
    const bottom = { ...EMPTY_ROLL, modifier: -ROLL_LIMITS.maxModifier };
    expect(canChangeModifier(top, 1)).toBe(false);
    expect(canChangeModifier(top, -1)).toBe(true);
    expect(changeModifier(top, 1)).toBe(top);
    expect(canChangeModifier(bottom, -1)).toBe(false);
    expect(changeModifier(bottom, -1)).toBe(bottom);
  });
});

describe('advantage', () => {
  it('applies only to exactly one d20, with or without a modifier', () => {
    expect(advantageApplies(build(20))).toBe(true);
    expect(advantageApplies(changeModifier(build(20), 1))).toBe(true);
    expect(advantageApplies(build(20, 20))).toBe(false);
    expect(advantageApplies(build(20, 6))).toBe(false);
    expect(advantageApplies(build(12))).toBe(false);
    expect(advantageApplies(EMPTY_ROLL)).toBe(false);
  });

  it('is set only where it applies', () => {
    expect(setMode(build(20), 'advantage').mode).toBe('advantage');
    expect(setMode(build(6), 'advantage').mode).toBe('none');
  });

  it('goes back to normal once the roll is no longer one d20', () => {
    const advantage = setMode(build(20), 'disadvantage');
    expect(addDie(advantage, 6).mode).toBe('none');
    expect(addDie(advantage, 20).mode).toBe('none');
    expect(removeDie(advantage, 20).mode).toBe('none');
    expect(changeModifier(advantage, 1).mode).toBe('disadvantage');
  });
});

describe('modifierText', () => {
  it('signs the modifier and shows 0 as 0', () => {
    expect(modifierText(2)).toBe('+2');
    expect(modifierText(-1)).toBe('-1');
    expect(modifierText(0)).toBe('0');
  });
});

describe('rollText', () => {
  it('joins the groups in die size order', () => {
    expect(rollText(build(8, 6, 6, 6))).toBe('3d6 + 1d8');
  });

  it('adds the modifier with its sign', () => {
    expect(rollText(changeModifier(changeModifier(build(8, 6, 6, 6), 1), 1))).toBe('3d6 + 1d8 + 2');
    expect(rollText(changeModifier(build(20), -1))).toBe('1d20 - 1');
  });

  it('is empty for nothing and the bare modifier without dice', () => {
    expect(rollText(EMPTY_ROLL)).toBe('');
    expect(rollText(changeModifier(EMPTY_ROLL, 1))).toBe('+1');
  });
});

describe('rollDice', () => {
  it('rolls each die once in order and adds the modifier', () => {
    const { random, asked } = fakeRandom([4, 2, 6, 7]);
    const spec = changeModifier(changeModifier(build(8, 6, 6, 6), 1), 1);
    const result = rollDice(spec, random);
    expect(asked).toEqual([6, 6, 6, 8]);
    expect(result.dice).toEqual([
      { sides: 6, value: 4, kept: true },
      { sides: 6, value: 2, kept: true },
      { sides: 6, value: 6, kept: true },
      { sides: 8, value: 7, kept: true },
    ]);
    expect(result.total).toBe(21);
    expect(result.natural).toBeNull();
    expect(result.spec).toEqual(spec);
  });

  it('rolls a d20 and d6s with advantage as plain kept dice and drops the mode', () => {
    const { random, asked } = fakeRandom([5, 2, 3]);
    const spec: RollSpec = {
      dice: [
        { sides: 20, count: 1 },
        { sides: 6, count: 2 },
      ],
      modifier: 0,
      mode: 'advantage',
    };
    const result = rollDice(spec, random);
    expect(asked).toEqual([6, 6, 20]);
    expect(result.dice).toHaveLength(3);
    expect(result.dice.every((die) => die.kept)).toBe(true);
    expect(result.spec.mode).toBe('none');
    expect(result.natural).toBeNull();
  });

  it('returns a clean spec for empty and unsorted groups', () => {
    const { random, asked } = fakeRandom([1, 2, 3]);
    const spec: RollSpec = {
      dice: [
        { sides: 8, count: 1 },
        { sides: 6, count: 0 },
        { sides: 4, count: 2 },
      ],
      modifier: 1,
      mode: 'none',
    };
    const result = rollDice(spec, random);
    expect(asked).toEqual([4, 4, 8]);
    expect(result.spec.dice).toEqual([
      { sides: 4, count: 2 },
      { sides: 8, count: 1 },
    ]);
    expect(rollText(result.spec)).toBe('2d4 + 1d8 + 1');
  });

  it('keeps the higher of two d20s with advantage', () => {
    const { random, asked } = fakeRandom([9, 15]);
    const result = rollDice(changeModifier(setMode(build(20), 'advantage'), 1), random);
    expect(asked).toEqual([20, 20]);
    expect(result.dice).toEqual([
      { sides: 20, value: 9, kept: false },
      { sides: 20, value: 15, kept: true },
    ]);
    expect(result.total).toBe(16);
  });

  it('keeps the lower of two d20s with disadvantage', () => {
    const { random } = fakeRandom([9, 15]);
    const result = rollDice(setMode(build(20), 'disadvantage'), random);
    expect(result.dice.map((die) => die.kept)).toEqual([true, false]);
    expect(result.total).toBe(9);
  });

  it('keeps exactly one of two equal d20s', () => {
    const { random } = fakeRandom([11, 11]);
    const result = rollDice(setMode(build(20), 'advantage'), random);
    expect(result.dice.filter((die) => die.kept)).toHaveLength(1);
    expect(result.total).toBe(11);
  });

  it('marks a natural 20 or 1 on a lone d20, by the kept die with advantage', () => {
    expect(rollDice(build(20), fakeRandom([20]).random).natural).toBe(20);
    expect(rollDice({ ...build(20), modifier: -3 }, fakeRandom([1]).random).natural).toBe(1);
    expect(rollDice(setMode(build(20), 'advantage'), fakeRandom([1, 20]).random).natural).toBe(20);
    expect(rollDice(setMode(build(20), 'disadvantage'), fakeRandom([1, 20]).random).natural).toBe(1);
    expect(rollDice(setMode(build(20), 'advantage'), fakeRandom([1, 19]).random).natural).toBeNull();
  });

  it('marks nothing natural when the d20 is not alone', () => {
    expect(rollDice(build(20, 20), fakeRandom([20, 1]).random).natural).toBeNull();
    expect(rollDice(build(20, 6), fakeRandom([6, 20]).random).natural).toBeNull();
  });
});

describe('doubleDice', () => {
  it('doubles every kind of die and keeps the modifier', () => {
    expect(doubleDice({ ...build(6, 6, 8), modifier: 3 })).toEqual({
      dice: [
        { sides: 6, count: 4 },
        { sides: 8, count: 2 },
      ],
      modifier: 3,
      mode: 'none',
    });
  });

  it('leaves a roll without dice as it is', () => {
    expect(doubleDice({ ...EMPTY_ROLL, modifier: 2 })).toEqual({ ...EMPTY_ROLL, modifier: 2 });
  });
});

describe('rollOutcome', () => {
  const plain = (spec: RollSpec): RollPart => ({ spec, type: null });

  it('rolls one part like rollDice and takes its total and natural', () => {
    const spec = { ...build(20), modifier: 5 };
    const outcome = rollOutcome([plain(spec)], fakeRandom([20]).random, { critical: false });
    expect(outcome.parts).toEqual([{ type: null, result: rollDice(spec, fakeRandom([20]).random) }]);
    expect(outcome.total).toBe(25);
    expect(outcome.natural).toBe(20);
    expect(outcome.critical).toBe(false);
  });

  it('rolls each part in order and adds up their totals', () => {
    const { random, asked } = fakeRandom([6, 5, 4]);
    const parts: RollPart[] = [
      { spec: { ...build(8), modifier: 3 }, type: 'bludgeoning' },
      { spec: build(6, 6), type: 'cold' },
    ];
    const outcome = rollOutcome(parts, random, { critical: false });
    expect(asked).toEqual([8, 6, 6]);
    expect(outcome.parts.map((part) => [part.type, part.result.total])).toEqual([
      ['bludgeoning', 9],
      ['cold', 9],
    ]);
    expect(outcome.total).toBe(18);
    expect(outcome.natural).toBeNull();
  });

  it('doubles the dice of every part on a critical and keeps the modifiers', () => {
    const { random, asked } = fakeRandom([1, 2, 3, 4, 5, 6]);
    const parts: RollPart[] = [
      { spec: { ...build(8), modifier: 3 }, type: 'slashing' },
      { spec: build(6, 6), type: 'fire' },
    ];
    const outcome = rollOutcome(parts, random, { critical: true });
    expect(asked).toEqual([8, 8, 6, 6, 6, 6]);
    expect(outcome.parts.map((part) => rollText(part.result.spec))).toEqual(['2d8 + 3', '4d6']);
    expect(outcome.total).toBe(1 + 2 + 3 + 3 + 4 + 5 + 6);
    expect(outcome.critical).toBe(true);
  });

  it("adds a part's critical dice to the doubled ones on a critical only", () => {
    const part: RollPart = { spec: { ...build(12), modifier: 3 }, type: 'slashing', criticalDice: [{ sides: 12, count: 2 }] };
    expect(rollText(rollOutcome([part], fakeRandom([1, 1, 1, 1]).random, { critical: true }).parts[0]?.result.spec ?? EMPTY_ROLL)).toBe('4d12 + 3');
    expect(rollText(rollOutcome([part], fakeRandom([1]).random, { critical: false }).parts[0]?.result.spec ?? EMPTY_ROLL)).toBe('1d12 + 3');
  });

  it('keeps a damage part at 0 or more but lets an untyped roll go below 0', () => {
    const typed = rollOutcome([{ spec: { ...build(4), modifier: -3 }, type: 'piercing' }], fakeRandom([1]).random, {
      critical: false,
    });
    expect(typed.parts[0]?.result.total).toBe(0);
    expect(typed.total).toBe(0);
    const untyped = rollOutcome([plain({ ...build(4), modifier: -3 })], fakeRandom([1]).random, { critical: false });
    expect(untyped.total).toBe(-2);
  });

  it('adds a damage part kept at 0 to the other parts', () => {
    const parts: RollPart[] = [
      { spec: { ...build(4), modifier: -3 }, type: 'piercing' },
      { spec: build(6), type: 'fire' },
    ];
    const outcome = rollOutcome(parts, fakeRandom([1, 4]).random, { critical: false });
    expect(outcome.parts.map((part) => [part.type, part.result.total])).toEqual([
      ['piercing', 0],
      ['fire', 4],
    ]);
    expect(outcome.total).toBe(4);
  });

  it('marks a natural only for a lone d20 part', () => {
    const lone = rollOutcome([plain(setMode(build(20), 'advantage'))], fakeRandom([1, 20]).random, { critical: false });
    expect(lone.natural).toBe(20);
    const two = rollOutcome([plain(build(20)), plain(build(6))], fakeRandom([20, 3]).random, { critical: false });
    expect(two.natural).toBeNull();
  });

  it('gives nothing for no parts', () => {
    expect(rollOutcome([], fakeRandom([]).random, { critical: false })).toEqual({
      parts: [],
      total: 0,
      natural: null,
      critical: false,
    });
  });
});

describe('diceText', () => {
  it('reads dice, a flat number, and dice plus a number', () => {
    expect(diceText('2d6')).toEqual({ dice: [{ sides: 6, count: 2 }], flat: 0 });
    expect(diceText('1d100')).toEqual({ dice: [{ sides: 100, count: 1 }], flat: 0 });
    expect(diceText('1')).toEqual({ dice: [], flat: 1 });
    expect(diceText('20')).toEqual({ dice: [], flat: 20 });
    expect(diceText('0')).toEqual({ dice: [], flat: 0 });
    expect(diceText('3d4 + 3')).toEqual({ dice: [{ sides: 4, count: 3 }], flat: 3 });
    expect(diceText('3 + 2')).toEqual({ dice: [], flat: 5 });
  });

  it('refuses anything else', () => {
    for (const text of ['', 'd6', '0d6', '1d7', '1d', '2d6+3', '2d6 - 1', '2d6 + 1d8', 'MA', ' 1d6']) {
      expect(diceText(text)).toBeNull();
    }
  });
});

describe('withBy', () => {
  it("names a companion's or an ally's roll, and leaves the character's unnamed", () => {
    expect(withBy({ kind: 'initiative' }, 'Wolf')).toEqual({ kind: 'initiative', by: 'Wolf' });
    const bite = { kind: 'attack', name: 'Bite', copy: null, critical: true } as const;
    expect(withBy(bite, 'Wolf')).toEqual({ ...bite, by: 'Wolf' });
    const own = withBy(bite, null);
    expect(own).toEqual(bite);
    expect(own).not.toHaveProperty('by');
  });
});
