import { describe, expect, it } from 'vitest';
import { NAME_MAX_LENGTH, parseName } from './name';

describe('parseName', () => {
  it('trims the name and keeps inner spaces', () => {
    expect(parseName('  The Salt  Road \n')).toEqual({ ok: true, name: 'The Salt  Road' });
  });

  it.each([
    ['an empty string', ''],
    ['only spaces', '   '],
    ['only whitespace', ' \t\n '],
  ])('rejects %s as empty', (_label, input) => {
    expect(parseName(input)).toEqual({ ok: false, reason: 'empty' });
  });

  it('accepts a name of exactly the maximum length', () => {
    const name = 'a'.repeat(NAME_MAX_LENGTH);
    expect(parseName(name)).toEqual({ ok: true, name });
  });

  it('rejects a name one character over the maximum', () => {
    expect(parseName('a'.repeat(NAME_MAX_LENGTH + 1))).toEqual({ ok: false, reason: 'tooLong' });
  });

  it('measures the length after trimming', () => {
    const name = 'a'.repeat(NAME_MAX_LENGTH);
    expect(parseName(`  ${name}  `)).toEqual({ ok: true, name });
  });
});
