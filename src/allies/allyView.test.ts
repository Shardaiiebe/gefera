import { describe, expect, it } from 'vitest';
import { attackDetails, hitPointsLine, splitSetAside } from './allyView';

describe('splitSetAside', () => {
  const wolf = { id: 'w', setAside: false };
  const hawk = { id: 'h', setAside: true };
  const bear = { id: 'b', setAside: false };

  it('splits by the set aside flag and keeps the order', () => {
    expect(splitSetAside([wolf, hawk, bear])).toEqual({ active: [wolf, bear], setAside: [hawk] });
  });

  it('returns two empty lists for no allies', () => {
    expect(splitSetAside([])).toEqual({ active: [], setAside: [] });
  });
});

describe('hitPointsLine', () => {
  const text = {
    plain: ({ current, max }: { current: number; max: number }) => `HP ${String(current)} / ${String(max)}`,
    withTemporary: ({ current, max, temporary }: { current: number; max: number; temporary: number }) =>
      `HP ${String(current)} / ${String(max)} · ${String(temporary)} temporary`,
  };

  it('leaves out temporary HP when there is none', () => {
    expect(hitPointsLine({ current: 7, max: 11, temporary: 0 }, text)).toBe('HP 7 / 11');
  });

  it('adds temporary HP when there is some', () => {
    expect(hitPointsLine({ current: 7, max: 11, temporary: 3 }, text)).toBe('HP 7 / 11 · 3 temporary');
  });
});

describe('attackDetails', () => {
  const toHit = (bonus: string) => `${bonus} to hit`;

  it.each([
    [4, '2d4 + 2 piercing', '+4 to hit · 2d4 + 2 piercing'],
    [-1, '1d4', '-1 to hit · 1d4'],
    [0, '', '+0 to hit'],
    [null, '1d6 fire', '1d6 fire'],
    [null, '', ''],
  ])('joins to hit %j and damage %j', (bonus, damage, expected) => {
    expect(attackDetails({ name: 'Bite', toHit: bonus, damage }, toHit, ' · ')).toBe(expected);
  });
});
