import { describe, expect, it } from 'vitest';
import { initialOf } from './initial';

describe('initialOf', () => {
  it('uppercases the first letter', () => {
    expect(initialOf('veylan')).toBe('V');
  });

  it('skips leading spaces', () => {
    expect(initialOf('  Thok')).toBe('T');
  });

  it('keeps a whole character outside the basic plane', () => {
    expect(initialOf('\u{1D504}bc')).toBe('\u{1D504}');
  });

  it('keeps a letter with its combining accent', () => {
    expect(initialOf('e\u0301lan')).toBe('E\u0301');
  });

  it('keeps a joined emoji sequence whole', () => {
    expect(initialOf('👩‍🚀 Pilot')).toBe('👩‍🚀');
  });

  it('gives nothing for an empty name', () => {
    expect(initialOf('')).toBe('');
  });
});
