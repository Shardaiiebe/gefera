import { describe, expect, it } from 'vitest';
import { parseLastCharacter } from './lastCharacter';

describe('parseLastCharacter', () => {
  it('reads nothing stored as no character', () => {
    expect(parseLastCharacter(null)).toBeNull();
  });

  it('reads an empty value as no character', () => {
    expect(parseLastCharacter('')).toBeNull();
  });

  it('reads a stored id', () => {
    expect(parseLastCharacter('0123-abcd')).toBe('0123-abcd');
  });
});
