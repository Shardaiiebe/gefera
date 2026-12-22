import { describe, expect, it } from 'vitest';
import { parseWholeNumber } from './wholeNumber';

describe('parseWholeNumber', () => {
  it.each([
    ['empty text', ''],
    ['only spaces', '   '],
    ['a negative number when the minimum is 0', '-1'],
    ['a decimal', '1.5'],
    ['a decimal comma', '1,5'],
    ['a letter', 'e'],
    ['exponent notation', '1e3'],
    ['a plus sign', '+5'],
    ['text around digits', '5 hp'],
    ['spaces inside', '1 0'],
    ['a lone minus', '-'],
  ])('rejects %s', (_label, text) => {
    expect(parseWholeNumber(text, 0, 30)).toEqual({ ok: false });
  });

  it('accepts the minimum and the maximum', () => {
    expect(parseWholeNumber('1', 1, 30)).toEqual({ ok: true, value: 1 });
    expect(parseWholeNumber('30', 1, 30)).toEqual({ ok: true, value: 30 });
  });

  it('rejects one below the minimum and one above the maximum', () => {
    expect(parseWholeNumber('0', 1, 30)).toEqual({ ok: false });
    expect(parseWholeNumber('31', 1, 30)).toEqual({ ok: false });
  });

  it('accepts a leading zero', () => {
    expect(parseWholeNumber('07', 1, 30)).toEqual({ ok: true, value: 7 });
  });

  it('trims surrounding spaces', () => {
    expect(parseWholeNumber('  12 ', 1, 30)).toEqual({ ok: true, value: 12 });
  });

  it('accepts a negative number when the range allows it', () => {
    expect(parseWholeNumber('-3', -5, 5)).toEqual({ ok: true, value: -3 });
  });

  it('turns minus zero into zero', () => {
    const result = parseWholeNumber('-0', -5, 5);
    expect(result.ok && Object.is(result.value, 0)).toBe(true);
  });

  it('rejects numbers too large to be exact', () => {
    expect(parseWholeNumber('99999999999999999999', 0, Number.MAX_VALUE)).toEqual({ ok: false });
  });
});
