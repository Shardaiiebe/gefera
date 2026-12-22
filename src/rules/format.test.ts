import { describe, expect, it } from 'vitest';
import { formatBonus, formatBonusIfKnown, formatHundredths, formatNumberIfKnown } from './format';

describe('formatBonus', () => {
  it.each([
    [0, '+0'],
    [-0, '+0'],
    [3, '+3'],
    [-1, '-1'],
    [12, '+12'],
  ])('formats %d as %s', (bonus, text) => {
    expect(formatBonus(bonus)).toBe(text);
  });
});

describe('formatBonusIfKnown', () => {
  it('formats a known bonus and leaves an unknown one empty', () => {
    expect(formatBonusIfKnown(2)).toBe('+2');
    expect(formatBonusIfKnown(null)).toBe('');
  });
});

describe('formatNumberIfKnown', () => {
  it('writes a known number and leaves an unknown one empty', () => {
    expect(formatNumberIfKnown(0)).toBe('0');
    expect(formatNumberIfKnown(14)).toBe('14');
    expect(formatNumberIfKnown(null)).toBe('');
  });
});

describe('formatHundredths', () => {
  it.each([
    [0, '0'],
    [5, '0.05'],
    [50, '0.5'],
    [150, '1.5'],
    [200, '2'],
    [1_205, '12.05'],
    [1_234, '12.34'],
    [999_999, '9999.99'],
  ])('formats %d as %s', (hundredths, text) => {
    expect(formatHundredths(hundredths)).toBe(text);
  });
});
