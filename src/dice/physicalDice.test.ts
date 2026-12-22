import { evaluate, isRollEvent } from 'pollyroll';
import { describe, expect, it } from 'vitest';
import { addDie, EMPTY_ROLL, rollOutcome, setMode, type RandomDie, type RollMode, type RollSpec } from '@/rules/dice';
import { diceSkin, THROW_LIMITS, throwOf } from './physicalDice';

const IDS = { id: 'roll-1', seed: '0123456789abcdef0123456789abcdef', createdAt: 0 };

function build(modifier: number, ...sides: number[]): RollSpec {
  return { ...sides.reduce(addDie, EMPTY_ROLL), modifier };
}

function scripted(values: readonly number[]): RandomDie {
  const queue = [...values];
  return () => queue.shift() ?? 1;
}

function outcomeOf(spec: RollSpec, values: readonly number[], critical = false) {
  return rollOutcome([{ spec, type: null }], scripted(values), { critical });
}

describe('throwOf', () => {
  it('throws our values, and pollyroll reads back our total', () => {
    const outcome = outcomeOf(build(-1, 6, 6, 6, 8), [4, 2, 6, 7]);
    const thrown = throwOf([outcome], IDS);
    expect(thrown?.event.notation).toBe('3d6+1d8-1');
    expect(thrown?.event.dice.map((die) => [die.type, die.value, die.group])).toEqual([
      ['d6', 4, 0],
      ['d6', 2, 0],
      ['d6', 6, 0],
      ['d8', 7, 1],
    ]);
    expect(thrown?.more).toBe(0);
    expect(isRollEvent(thrown?.event)).toBe(true);
    expect(thrown === null ? null : evaluate(thrown.event).total).toBe(outcome.total);
  });

  it('throws a d100 as one die, which pollyroll splits into tens and ones', () => {
    for (const value of [1, 37, 100]) {
      const thrown = throwOf([outcomeOf(build(0, 100), [value])], IDS);
      expect(thrown?.event.dice).toEqual([{ type: 'd100', value, group: 0, wave: 0 }]);
      expect(isRollEvent(thrown?.event)).toBe(true);
    }
  });

  it.each<[RollMode, number[], string, number[]]>([
    ['advantage', [16, 8], '2d20kh1', [1]],
    ['advantage', [3, 19], '2d20kh1', [0]],
    ['advantage', [12, 12], '2d20kh1', [1]],
    ['disadvantage', [16, 8], '2d20kl1', [0]],
    ['disadvantage', [5, 5], '2d20kl1', [1]],
  ])('drops the same d20 as we do with %s %j', (mode, values, notation, dropped) => {
    const outcome = outcomeOf(setMode(build(2, 20), mode), values);
    const thrown = throwOf([outcome], IDS);
    expect(thrown?.event.notation).toBe(`${notation}+2`);
    const ours = outcome.parts[0]?.result.dice.flatMap((die, index) => (die.kept ? [] : [index]));
    expect(ours).toEqual(dropped);
    const summary = thrown === null ? null : evaluate(thrown.event);
    expect(summary?.groups[0]?.dropped).toEqual(dropped);
    expect(summary?.total).toBe(outcome.total);
  });

  it('throws the doubled dice of a critical', () => {
    const thrown = throwOf([outcomeOf(build(3, 6, 6), [1, 2, 3, 4], true)], IDS);
    expect(thrown?.event.notation).toBe('4d6+3');
    expect(isRollEvent(thrown?.event)).toBe(true);
  });

  it('throws a run of parts with the same die as separate groups', () => {
    const outcome = rollOutcome(
      [
        { spec: build(0, 6), type: 'fire' },
        { spec: build(0, 6), type: 'cold' },
      ],
      scripted([5, 2]),
      { critical: false },
    );
    const thrown = throwOf([outcome], IDS);
    expect(thrown?.event.notation).toBe('1d6+1d6');
    expect(thrown?.event.dice.map((die) => die.group)).toEqual([0, 1]);
    expect(isRollEvent(thrown?.event)).toBe(true);
  });

  it('throws several rolls together, such as one attack per beam', () => {
    const beams = [outcomeOf(build(5, 20), [17]), outcomeOf(build(5, 20), [3])];
    const thrown = throwOf(beams, IDS);
    expect(thrown?.event.notation).toBe('1d20+1d20+10');
    expect(thrown?.event.dice.map((die) => die.value)).toEqual([17, 3]);
    expect(isRollEvent(thrown?.event)).toBe(true);
  });

  it('draws the first 30 dice of a bigger roll and counts the rest', () => {
    const critical = throwOf([outcomeOf(build(0, ...Array<number>(20).fill(6)), [], true)], IDS);
    expect(critical?.event.notation).toBe(`${String(THROW_LIMITS.bodies)}d6`);
    expect(critical?.more).toBe(10);
    expect(isRollEvent(critical?.event)).toBe(true);

    const mixed = throwOf([outcomeOf(build(0, ...Array<number>(20).fill(6), ...Array<number>(20).fill(8)), [])], IDS);
    expect(mixed?.event.notation).toBe('20d6+10d8');
    expect(mixed?.more).toBe(10);
    expect(isRollEvent(mixed?.event)).toBe(true);
  });

  it('counts a d100 as two dice drawn', () => {
    const thrown = throwOf([outcomeOf(build(0, ...Array<number>(20).fill(100)), [])], IDS);
    expect(thrown?.event.notation).toBe(`${String(THROW_LIMITS.bodies / 2)}d100`);
    expect(thrown?.more).toBe(5);
    expect(isRollEvent(thrown?.event)).toBe(true);
  });

  it('keeps to the 20 terms pollyroll allows', () => {
    const parts = Array.from({ length: 25 }, (_, index) => ({ spec: build(0, index % 2 === 0 ? 4 : 6), type: 'fire' }));
    const thrown = throwOf([rollOutcome(parts, scripted([]), { critical: false })], IDS);
    expect(thrown?.event.dice).toHaveLength(THROW_LIMITS.terms);
    expect(thrown?.more).toBe(5);
    expect(isRollEvent(thrown?.event)).toBe(true);
  });

  it('throws nothing without dice', () => {
    expect(throwOf([outcomeOf(build(5), [])], IDS)).toBeNull();
    expect(throwOf([], IDS)).toBeNull();
  });
});

describe('diceSkin', () => {
  it('is a skin pollyroll accepts', () => {
    const skin = diceSkin({ body: '#8b2f1c', label: '#ffffff' });
    const event = { v: 1, id: 'a', notation: '1d6', dice: [{ type: 'd6', value: 1, group: 0, wave: 0 }], modifier: 0, seed: IDS.seed, createdAt: 0, skin };
    expect(isRollEvent(event)).toBe(true);
  });
});
