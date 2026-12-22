import type { Range } from './character';

export const COINS = ['cp', 'sp', 'ep', 'gp', 'pp'] as const;

export type Coin = (typeof COINS)[number];

export type Coins = Record<Coin, number>;

export const COIN_LIMITS = { amount: { min: 0, max: 999_999 } } as const satisfies { amount: Range };

export function noCoins(): Coins {
  return { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
}

export function addCoins(a: Readonly<Coins>, b: Readonly<Coins>): Coins {
  return Object.fromEntries(COINS.map((coin) => [coin, Math.min(COIN_LIMITS.amount.max, a[coin] + b[coin])])) as Coins;
}

export function totalCoins(coins: Readonly<Coins>): number {
  return COINS.reduce((sum, coin) => sum + coins[coin], 0);
}

export type TransferResult = { ok: true; from: Coins; to: Coins } | { ok: false; reason: 'notEnough' | 'tooMany' };

export function transferCoins(from: Readonly<Coins>, to: Readonly<Coins>, amount: Readonly<Coins>): TransferResult {
  if (COINS.some((coin) => !Number.isSafeInteger(amount[coin]) || amount[coin] < 0)) {
    throw new RangeError('Coin amounts must be whole numbers of 0 or more.');
  }
  if (COINS.some((coin) => amount[coin] > from[coin])) {
    return { ok: false, reason: 'notEnough' };
  }
  if (COINS.some((coin) => to[coin] + amount[coin] > COIN_LIMITS.amount.max)) {
    return { ok: false, reason: 'tooMany' };
  }
  const moved = (sign: 1 | -1, coins: Readonly<Coins>): Coins => {
    const result = noCoins();
    for (const coin of COINS) {
      result[coin] = coins[coin] + sign * amount[coin];
    }
    return result;
  };
  return { ok: true, from: moved(-1, from), to: moved(1, to) };
}
