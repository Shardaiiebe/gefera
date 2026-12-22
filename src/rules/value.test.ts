import { describe, expect, it } from 'vitest';
import type { Value, ValueContext } from '@/domain/effects';
import { evaluate } from './value';

const context = (overrides: Partial<ValueContext> = {}): ValueContext => ({
  level: 4,
  abilityModifiers: { str: -1, dex: 3, con: 1, int: 0, wis: 3, cha: 1 },
  proficiencyBonus: 2,
  ...overrides,
});

describe('evaluate', () => {
  it('returns a fixed value', () => {
    expect(evaluate({ kind: 'fixed', value: 3 }, context())).toBe(3);
    expect(evaluate({ kind: 'fixed', value: 0 }, context())).toBe(0);
  });

  describe('perLevel', () => {
    const channelDivinity: Value = { kind: 'perLevel', values: [0, 1, 1, 1, 1, 2] };

    it('reads the entry for the level', () => {
      expect(evaluate(channelDivinity, context({ level: 1 }))).toBe(0);
      expect(evaluate(channelDivinity, context({ level: 2 }))).toBe(1);
      expect(evaluate(channelDivinity, context({ level: 6 }))).toBe(2);
    });

    it('repeats the last entry past the end of the table', () => {
      expect(evaluate(channelDivinity, context({ level: 17 }))).toBe(2);
    });

    it('reads the first entry below level 1', () => {
      expect(evaluate(channelDivinity, context({ level: 0 }))).toBe(0);
      expect(evaluate({ kind: 'perLevel', values: [5, 6] }, context({ level: 0 }))).toBe(5);
    });

    it('is 0 for an empty table', () => {
      expect(evaluate({ kind: 'perLevel', values: [] }, context())).toBe(0);
    });
  });

  describe('abilityModifier', () => {
    it('is the modifier', () => {
      expect(evaluate({ kind: 'abilityModifier', ability: 'wis' }, context())).toBe(3);
    });

    it('adds plus', () => {
      expect(evaluate({ kind: 'abilityModifier', ability: 'cha', plus: 1 }, context())).toBe(2);
    });

    it('is at least min', () => {
      expect(evaluate({ kind: 'abilityModifier', ability: 'int', min: 1 }, context())).toBe(1);
      expect(evaluate({ kind: 'abilityModifier', ability: 'dex', min: 1 }, context())).toBe(3);
    });

    it('never goes below 0', () => {
      expect(evaluate({ kind: 'abilityModifier', ability: 'str' }, context())).toBe(0);
    });
  });

  describe('level', () => {
    it('is the level', () => {
      expect(evaluate({ kind: 'level' }, context({ level: 7 }))).toBe(7);
    });

    it('multiplies by times', () => {
      expect(evaluate({ kind: 'level', times: 5 }, context({ level: 3 }))).toBe(15);
    });

    it('divides and rounds down by default', () => {
      expect(evaluate({ kind: 'level', divide: 2 }, context({ level: 5 }))).toBe(2);
      expect(evaluate({ kind: 'level', divide: 3, round: 'down' }, context({ level: 5 }))).toBe(1);
    });

    it('rounds up when asked', () => {
      expect(evaluate({ kind: 'level', divide: 2, round: 'up' }, context({ level: 5 }))).toBe(3);
    });

    it('is at least min', () => {
      expect(evaluate({ kind: 'level', divide: 3, min: 1 }, context({ level: 2 }))).toBe(1);
    });
  });

  describe('proficiencyBonus', () => {
    it('is the proficiency bonus', () => {
      expect(evaluate({ kind: 'proficiencyBonus' }, context({ proficiencyBonus: 3 }))).toBe(3);
    });

    it('multiplies by times', () => {
      expect(evaluate({ kind: 'proficiencyBonus', times: 2 }, context({ proficiencyBonus: 3 }))).toBe(6);
    });

    it('halves rounding down', () => {
      expect(evaluate({ kind: 'proficiencyBonus', divide: 2 }, context({ proficiencyBonus: 3 }))).toBe(1);
      expect(evaluate({ kind: 'proficiencyBonus', divide: 1 }, context({ proficiencyBonus: 3 }))).toBe(3);
      expect(evaluate({ kind: 'proficiencyBonus', divide: 2, round: 'down' }, context({ proficiencyBonus: 3 }))).toBe(1);
    });

    it('halves rounding up when asked', () => {
      expect(evaluate({ kind: 'proficiencyBonus', divide: 2, round: 'up' }, context({ proficiencyBonus: 3 }))).toBe(2);
      expect(evaluate({ kind: 'proficiencyBonus', divide: 2, round: 'up' }, context({ proficiencyBonus: 4 }))).toBe(2);
    });
  });
});
