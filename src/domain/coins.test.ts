import { describe, expect, it } from 'vitest';
import { addCoins, COIN_LIMITS, noCoins, totalCoins, transferCoins, type Coins } from './coins';

function coins(values: Partial<Coins>): Coins {
  return { ...noCoins(), ...values };
}

describe('noCoins', () => {
  it('gives a fresh object of zeroes each call', () => {
    const first = noCoins();
    expect(first).toEqual({ cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 });
    expect(noCoins()).not.toBe(first);
  });
});

describe('totalCoins', () => {
  it('counts every coin regardless of kind', () => {
    expect(totalCoins(coins({ cp: 3, sp: 4, ep: 1, gp: 10, pp: 2 }))).toBe(20);
    expect(totalCoins(noCoins())).toBe(0);
  });
});

describe('transferCoins', () => {
  it('moves the exact amount', () => {
    expect(transferCoins(coins({ gp: 10, sp: 5 }), coins({ gp: 1 }), coins({ gp: 10, sp: 2 }))).toEqual({
      ok: true,
      from: coins({ sp: 3 }),
      to: coins({ gp: 11, sp: 2 }),
    });
  });

  it('refuses more than there is', () => {
    expect(transferCoins(coins({ gp: 10 }), noCoins(), coins({ gp: 11 }))).toEqual({ ok: false, reason: 'notEnough' });
  });

  it('refuses to take the destination over 999,999', () => {
    expect(transferCoins(coins({ cp: 2 }), coins({ cp: 999_998 }), coins({ cp: 2 }))).toEqual({
      ok: false,
      reason: 'tooMany',
    });
    expect(transferCoins(coins({ cp: 2 }), coins({ cp: 999_998 }), coins({ cp: 1 })).ok).toBe(true);
  });

  it('accepts an amount of nothing and changes nothing', () => {
    expect(transferCoins(coins({ pp: 1 }), coins({ ep: 2 }), noCoins())).toEqual({
      ok: true,
      from: coins({ pp: 1 }),
      to: coins({ ep: 2 }),
    });
  });

  it.each([-1, 1.5])('throws on the amount %d', (amount) => {
    expect(() => transferCoins(coins({ gp: 5 }), noCoins(), coins({ gp: amount }))).toThrow(RangeError);
  });
});

describe('addCoins', () => {
  it('adds per coin without going over the limit', () => {
    expect(addCoins(coins({ gp: 15, sp: 3 }), coins({ gp: 50, cp: 2 }))).toEqual(coins({ gp: 65, sp: 3, cp: 2 }));
    expect(addCoins(coins({ gp: COIN_LIMITS.amount.max }), coins({ gp: 1 })).gp).toBe(COIN_LIMITS.amount.max);
  });
});
