import { describe, expect, it } from 'vitest';
import { restoreOnInvalid } from './restoreOnInvalid';

describe('restoreOnInvalid', () => {
  it('restores the text from before editing when keystrokes saved an in-between value', () => {
    expect(restoreOnInvalid({ focusText: '10', savedText: '29' })).toBe('10');
  });

  it('restores nothing when the saved value is still the one from before editing', () => {
    expect(restoreOnInvalid({ focusText: '10', savedText: '10' })).toBeNull();
  });
});
