import { describe, expect, it } from 'vitest';
import { rollOutcome } from './dice';
import { lineHealDice, lineHealParts, spentSlotLevel } from './lineHeal';

const SECOND_WIND = { dice: '1d10', flat: 5, perSlotLevel: false };
const BEAST_FORM = { dice: '1d8', flat: 0, perSlotLevel: true };

describe('lineHealDice', () => {
  it('keeps the dice of a line that does not grow with the slot', () => {
    expect(lineHealDice(SECOND_WIND, null)).toBe('1d10');
    expect(lineHealDice(SECOND_WIND, 4)).toBe('1d10');
  });

  it('multiplies the dice by the level of the spent slot', () => {
    expect(lineHealDice(BEAST_FORM, 3)).toBe('3d8');
    expect(lineHealDice({ ...BEAST_FORM, dice: '2d4' }, 2)).toBe('4d4');
  });

  it('keeps the dice per slot level before a slot is spent', () => {
    expect(lineHealDice(BEAST_FORM, null)).toBe('1d8');
  });

  it('reads no dice it cannot roll', () => {
    expect(lineHealDice({ ...SECOND_WIND, dice: '1d3' }, null)).toBeNull();
    expect(lineHealDice({ ...SECOND_WIND, dice: '5' }, null)).toBeNull();
  });
});

describe('lineHealParts', () => {
  it('rolls the dice with the flat amount added', () => {
    expect(lineHealParts(SECOND_WIND, null)).toEqual([{ spec: { dice: [{ sides: 10, count: 1 }], modifier: 5, mode: 'none' }, type: null }]);
    const outcome = rollOutcome(lineHealParts(SECOND_WIND, null) ?? [], () => 7, { critical: false });
    expect(outcome.total).toBe(12);
  });

  it('rolls the dice of the spent slot level', () => {
    const outcome = rollOutcome(lineHealParts(BEAST_FORM, 3) ?? [], () => 8, { critical: false });
    expect(outcome.total).toBe(24);
  });

  it('has no parts for dice it cannot roll', () => {
    expect(lineHealParts({ ...SECOND_WIND, dice: '1d3' }, null)).toBeNull();
  });
});

describe('spentSlotLevel', () => {
  it('takes the level of a slot, and the pact level for a pact slot', () => {
    expect(spentSlotLevel({ kind: 'slot', level: 3 }, 5)).toBe(3);
    expect(spentSlotLevel({ kind: 'pact' }, 5)).toBe(5);
  });
});
