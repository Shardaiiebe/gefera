import { parseNumberField, type FieldIssue } from './characterInput';
import { COIN_LIMITS, COINS, noCoins, totalCoins, type Coin, type Coins } from './coins';

export type CoinForm = Record<Coin, string>;

export type CoinFormIssues = Partial<Record<Coin, FieldIssue>>;

export type CoinMoveResult =
  | { ok: true; amount: Coins }
  | { ok: false; reason: 'invalid'; issues: CoinFormIssues }
  | { ok: false; reason: 'nothing' };

export function blankCoinForm(): CoinForm {
  return { cp: '', sp: '', ep: '', gp: '', pp: '' };
}

export function parseCoinMoveForm(form: Readonly<CoinForm>): CoinMoveResult {
  const amount = noCoins();
  const issues: CoinFormIssues = {};
  for (const coin of COINS) {
    const text = form[coin];
    const parsed = text.trim() === '' ? { ok: true as const, value: 0 } : parseNumberField(text, COIN_LIMITS.amount);
    if (parsed.ok) {
      amount[coin] = parsed.value;
    } else {
      issues[coin] = parsed.issue;
    }
  }
  if (COINS.some((coin) => issues[coin] !== undefined)) {
    return { ok: false, reason: 'invalid', issues };
  }
  return totalCoins(amount) === 0 ? { ok: false, reason: 'nothing' } : { ok: true, amount };
}

export function withoutCoinIssue(issues: CoinFormIssues, coin: Coin): CoinFormIssues {
  const rest: CoinFormIssues = {};
  for (const other of COINS) {
    const issue = issues[other];
    if (other !== coin && issue !== undefined) {
      rest[other] = issue;
    }
  }
  return rest;
}
