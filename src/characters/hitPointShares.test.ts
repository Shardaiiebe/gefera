import { describe, expect, it } from 'vitest';
import { hitPointShares } from './hitPointShares';

describe('hitPointShares', () => {
  it('fills current HP as a share of the maximum and leaves the rest empty', () => {
    expect(hitPointShares(24, 0, 32)).toEqual({ current: 75, temporary: 0 });
    expect(hitPointShares(32, 0, 32)).toEqual({ current: 100, temporary: 0 });
  });

  it('puts temporary HP after current HP, sized against the maximum', () => {
    expect(hitPointShares(20, 5, 50)).toEqual({ current: 40, temporary: 10 });
  });

  it('scales both down when they reach past the maximum, so the bar is full', () => {
    expect(hitPointShares(30, 10, 32)).toEqual({ current: 75, temporary: 25 });
    expect(hitPointShares(32, 8, 32)).toEqual({ current: 80, temporary: 20 });
  });

  it('is empty at 0 HP and fills with temporary HP alone', () => {
    expect(hitPointShares(0, 0, 32)).toEqual({ current: 0, temporary: 0 });
    expect(hitPointShares(0, 8, 32)).toEqual({ current: 0, temporary: 25 });
  });

  it('copes with a maximum of 0', () => {
    expect(hitPointShares(0, 0, 0)).toEqual({ current: 0, temporary: 0 });
    expect(hitPointShares(0, 5, 0)).toEqual({ current: 0, temporary: 100 });
    expect(hitPointShares(4, 0, 0)).toEqual({ current: 100, temporary: 0 });
  });
});
