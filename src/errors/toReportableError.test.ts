import { describe, expect, it } from 'vitest';
import { toReportableError } from './toReportableError';

describe('toReportableError', () => {
  it('uses the message of an Error as detail', () => {
    expect(toReportableError(new Error('Disk full'))).toEqual({ messageKey: 'errors.generic', detail: 'Disk full' });
  });

  it('uses the message of an Error subclass', () => {
    expect(toReportableError(new TypeError('x is undefined'))).toEqual({
      messageKey: 'errors.generic',
      detail: 'x is undefined',
    });
  });

  it('uses a thrown string as detail', () => {
    expect(toReportableError('Script error.')).toEqual({ messageKey: 'errors.generic', detail: 'Script error.' });
  });

  it('uses a string message property of a plain object', () => {
    expect(toReportableError({ message: 'Quota exceeded' })).toEqual({
      messageKey: 'errors.generic',
      detail: 'Quota exceeded',
    });
  });

  it('uses the given message key with the detail', () => {
    expect(toReportableError(new Error('Quota exceeded'), 'errors.looksNotSaved')).toEqual({
      messageKey: 'errors.looksNotSaved',
      detail: 'Quota exceeded',
    });
  });

  it('trims the detail', () => {
    expect(toReportableError('  Oops \n')).toEqual({ messageKey: 'errors.generic', detail: 'Oops' });
  });

  it.each([
    ['an empty Error', new Error('')],
    ['a blank string', '   '],
    ['undefined', undefined],
    ['null', null],
    ['a number', 42],
    ['an object without a message', { code: 1 }],
    ['an object with a non-string message', { message: 42 }],
  ])('has no detail for %s', (_label, value) => {
    const result = toReportableError(value);
    expect(result).toEqual({ messageKey: 'errors.generic' });
    expect(result).not.toHaveProperty('detail');
  });
});
