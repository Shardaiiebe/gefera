import { describe, expect, it } from 'vitest';
import { blankCoinForm, parseCoinMoveForm, withoutCoinIssue } from './coinInput';

describe('withoutCoinIssue', () => {
  it('drops the issue of one coin and keeps the others', () => {
    const range = { kind: 'range', min: 0, max: 999_999 } as const;
    expect(withoutCoinIssue({ cp: range, gp: range }, 'cp')).toEqual({ gp: range });
    expect(withoutCoinIssue({}, 'pp')).toEqual({});
  });
});

describe('parseCoinMoveForm', () => {
  it('reads the amounts, empty fields as none', () => {
    expect(parseCoinMoveForm({ ...blankCoinForm(), gp: '12', sp: ' 5 ' })).toEqual({
      ok: true,
      amount: { cp: 0, sp: 5, ep: 0, gp: 12, pp: 0 },
    });
  });

  it('refuses moving nothing', () => {
    expect(parseCoinMoveForm(blankCoinForm())).toEqual({ ok: false, reason: 'nothing' });
    expect(parseCoinMoveForm({ ...blankCoinForm(), gp: '0' })).toEqual({ ok: false, reason: 'nothing' });
  });

  it('names every field that is not a whole number in range', () => {
    expect(parseCoinMoveForm({ ...blankCoinForm(), cp: 'x', gp: '3', pp: '1000000' })).toEqual({
      ok: false,
      reason: 'invalid',
      issues: {
        cp: { kind: 'range', min: 0, max: 999_999 },
        pp: { kind: 'range', min: 0, max: 999_999 },
      },
    });
  });

  it('refuses negative amounts', () => {
    expect(parseCoinMoveForm({ ...blankCoinForm(), sp: '-2' })).toMatchObject({ ok: false, reason: 'invalid' });
  });
});
