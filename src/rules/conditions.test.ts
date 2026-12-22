import { describe, expect, it } from 'vitest';
import { newCharacter, type Character } from '@/domain/character';
import { parseName } from '@/domain/name';
import {
  CONDITIONS,
  INCAPACITATING,
  incapacitatedBy,
  inListOrder,
  sameConditions,
  setCondition,
  setConditions,
  setExhaustion,
  withCondition,
} from './conditions';

const parsed = parseName('Veylan');
if (!parsed.ok) {
  throw new Error('Invalid test name');
}

const concentrating: Character = {
  ...newCharacter({ id: 'c1', campaignId: 'k1', name: parsed.name, now: 1 }),
  conditions: ['poisoned'],
  concentration: 'Bless',
};

describe('CONDITIONS', () => {
  it('has the 14 SRD conditions, and the incapacitating ones are among them', () => {
    expect(CONDITIONS).toHaveLength(14);
    expect(new Set(CONDITIONS).size).toBe(14);
    expect(INCAPACITATING.every((condition) => CONDITIONS.includes(condition))).toBe(true);
  });
});

describe('withCondition', () => {
  it('switches a condition on or off once, in list order', () => {
    expect(withCondition(['poisoned'], 'blinded', true)).toEqual(['blinded', 'poisoned']);
    expect(withCondition(['poisoned'], 'poisoned', true)).toEqual(['poisoned']);
    expect(withCondition(['blinded', 'poisoned'], 'blinded', false)).toEqual(['poisoned']);
    expect(withCondition([], 'prone', false)).toEqual([]);
  });
});

describe('setCondition', () => {
  it('keeps concentration for a condition that does not incapacitate', () => {
    expect(setCondition(concentrating, 'prone', true)).toEqual({
      ...concentrating,
      conditions: ['poisoned', 'prone'],
    });
  });

  it.each(INCAPACITATING)('ends concentration when %s is switched on', (condition) => {
    expect(setCondition(concentrating, condition, true).concentration).toBeNull();
  });

  it('keeps concentration when an incapacitating condition is switched off', () => {
    const stunned = { ...concentrating, conditions: ['stunned' as const] };
    expect(setCondition(stunned, 'stunned', false)).toEqual({ ...stunned, conditions: [] });
  });
});

describe('setExhaustion', () => {
  it.each([
    [3, 3],
    [0, 0],
    [6, 6],
    [7, 6],
    [-1, 0],
  ])('level %i becomes %i', (level, expected) => {
    expect(setExhaustion(concentrating, level).exhaustion).toBe(expected);
  });
});

describe('inListOrder', () => {
  it('puts conditions in list order', () => {
    expect(inListOrder(['prone', 'blinded', 'poisoned'])).toEqual(['blinded', 'poisoned', 'prone']);
    expect(inListOrder([])).toEqual([]);
  });
});

describe('incapacitatedBy', () => {
  it('names the incapacitating condition, preferring a specific one over Incapacitated', () => {
    expect(incapacitatedBy(['poisoned', 'stunned'])).toBe('stunned');
    expect(incapacitatedBy(['incapacitated', 'unconscious'])).toBe('unconscious');
    expect(incapacitatedBy(['incapacitated', 'prone'])).toBe('incapacitated');
  });

  it('is null without an incapacitating condition', () => {
    expect(incapacitatedBy(['poisoned', 'prone'])).toBeNull();
    expect(incapacitatedBy([])).toBeNull();
  });
});

describe('sameConditions', () => {
  it('compares conditions in any order', () => {
    expect(sameConditions(['prone', 'blinded'], ['blinded', 'prone'])).toBe(true);
    expect(sameConditions(['prone'], ['prone', 'blinded'])).toBe(false);
    expect(sameConditions([], [])).toBe(true);
  });
});

describe('setConditions', () => {
  it('switches conditions on and off and sets exhaustion in one go', () => {
    expect(setConditions(concentrating, ['prone', 'blinded'], 2)).toEqual({
      ...concentrating,
      conditions: ['blinded', 'prone'],
      exhaustion: 2,
    });
  });

  it('ends concentration when an incapacitating condition is switched on', () => {
    expect(setConditions(concentrating, ['poisoned', 'stunned'], 0)).toEqual({
      ...concentrating,
      conditions: ['poisoned', 'stunned'],
      concentration: null,
    });
  });

  it('leaves concentration alone when an incapacitating condition was already on', () => {
    const stunned: Character = { ...concentrating, conditions: ['stunned'] };
    expect(setConditions(stunned, ['stunned', 'prone'], 0).concentration).toBe('Bless');
  });

  it('keeps exhaustion within 0 to 6', () => {
    expect(setConditions(concentrating, [], 9).exhaustion).toBe(6);
  });
});
