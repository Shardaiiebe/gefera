import { describe, expect, it } from 'vitest';
import type { DiceGroup, RollPart } from '@/rules/dice';
import { typedRoll, typedRollTotal } from './typedRollInput';

const part = (dice: DiceGroup[], modifier: number): RollPart => ({ spec: { dice, modifier, mode: 'none' }, type: null });

// False Life: 1d4 + 4, and 1d4 + 9 with a level 2 slot.
const FALSE_LIFE = [part([{ sides: 4, count: 1 }], 4)];
const FALSE_LIFE_2 = [part([{ sides: 4, count: 1 }], 9)];

describe('typedRoll', () => {
  it('takes the range of the dice and the modifier', () => {
    expect(typedRoll(FALSE_LIFE)).toEqual({ dice: [{ sides: 4, count: 1 }], range: { min: 1, max: 4 }, modifier: 4 });
    expect(typedRoll([part([{ sides: 4, count: 2 }], 0)]).range).toEqual({ min: 2, max: 8 });
  });

  it('sums the dice and modifiers of every part, same dice together', () => {
    const parts = [part([{ sides: 6, count: 1 }], 1), part([{ sides: 4, count: 1 }, { sides: 6, count: 2 }], 2)];
    expect(typedRoll(parts)).toEqual({
      dice: [
        { sides: 4, count: 1 },
        { sides: 6, count: 3 },
      ],
      range: { min: 4, max: 22 },
      modifier: 3,
    });
  });
});

describe('typedRollTotal', () => {
  it('adds the modifier to a roll the dice can show', () => {
    expect(typedRollTotal('3', typedRoll(FALSE_LIFE))).toEqual({ ok: true, value: 7 });
    expect(typedRollTotal(' 1 ', typedRoll(FALSE_LIFE))).toEqual({ ok: true, value: 5 });
    expect(typedRollTotal('4', typedRoll(FALSE_LIFE_2))).toEqual({ ok: true, value: 13 });
  });

  it('refuses a roll outside the dice or not a whole number', () => {
    const issue = { ok: false, issue: { kind: 'range', min: 1, max: 4 } };
    for (const text of ['0', '5', '', 'two', '2.5', '-1']) {
      expect(typedRollTotal(text, typedRoll(FALSE_LIFE))).toEqual(issue);
    }
    expect(typedRollTotal('1', typedRoll([part([{ sides: 4, count: 2 }], 0)]))).toEqual({ ok: false, issue: { kind: 'range', min: 2, max: 8 } });
  });
});
