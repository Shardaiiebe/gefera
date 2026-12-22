import { describe, expect, it } from 'vitest';
import { parseHundredths } from './decimal';

describe('parseHundredths', () => {
  it.each([
    ['0', 0],
    ['0.05', 5],
    ['.5', 50],
    ['1.5', 150],
    ['12', 1_200],
    ['12.34', 1_234],
    [' 2.50 ', 250],
    ['9999.99', 999_999],
  ])('reads "%s" as %d', (text, value) => {
    expect(parseHundredths(text, 0, 999_999)).toEqual({ ok: true, value });
  });

  it.each(['1.234', '-1', '1e2', '', ' ', '.', '1.', '1,5', '0x10', '10000', '1 2'])('rejects "%s"', (text) => {
    expect(parseHundredths(text, 0, 999_999)).toEqual({ ok: false });
  });

  it('applies the minimum', () => {
    expect(parseHundredths('0.04', 5, 100)).toEqual({ ok: false });
    expect(parseHundredths('0.05', 5, 100)).toEqual({ ok: true, value: 5 });
  });

  it('rejects a number too large to be exact', () => {
    expect(parseHundredths('90071992547409.93', 0, Number.MAX_SAFE_INTEGER)).toEqual({ ok: false });
  });
});
