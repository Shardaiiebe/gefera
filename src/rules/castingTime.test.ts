import { describe, expect, it } from 'vitest';
import { castingActionType } from './castingTime';

describe('castingActionType', () => {
  it.each([
    ['1 action', 'action'],
    ['1 bonus action', 'bonus'],
    ['1 reaction, which you take in response to being damaged by a creature within 60 feet of you that you can see', 'reaction'],
    ['1 minute', 'free'],
    ['10 minutes', 'free'],
    ['1 hour', 'free'],
    ['24 hours', 'free'],
    ['1 action or 8 hours', 'action'],
    ['', 'action'],
    ['Action', 'action'],
    ['Bonus action', 'bonus'],
    ['bonus action', 'bonus'],
    ['1 Bonus Action', 'bonus'],
    ['Reaction', 'reaction'],
    ['Reaction, when an ally falls', 'reaction'],
    ['2 actions', 'action'],
    ['Special', 'action'],
  ])('puts "%s" on the %s line', (castingTime, type) => {
    expect(castingActionType(castingTime)).toBe(type);
  });
});
