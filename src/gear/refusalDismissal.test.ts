import { describe, expect, it } from 'vitest';
import { dismissesRefusal, type OutsideEvent } from './refusalDismissal';

describe('dismissesRefusal', () => {
  it.each<[string, OutsideEvent, boolean]>([
    ['a click outside the row', { type: 'click', inside: false, lastInput: 'pointer' }, true],
    ['a keyboard click outside the row', { type: 'click', inside: false, lastInput: 'keyboard' }, true],
    ['keyboard focus outside the row', { type: 'focusin', inside: false, lastInput: 'keyboard' }, true],
    ['focus outside the row from a press', { type: 'focusin', inside: false, lastInput: 'pointer' }, false],
    ['a click inside the row', { type: 'click', inside: true, lastInput: 'pointer' }, false],
    ['keyboard focus inside the row', { type: 'focusin', inside: true, lastInput: 'keyboard' }, false],
  ])('%s', (_label, event, dismisses) => {
    expect(dismissesRefusal(event)).toBe(dismisses);
  });
});
