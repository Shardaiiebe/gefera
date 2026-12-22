import { describe, expect, it } from 'vitest';
import { memberSummary } from './partyText';

describe('memberSummary', () => {
  const playedBy = (player: string) => `Played by ${player}`;

  it.each([
    ['Fighter', 'Sam', 'Fighter · Played by Sam'],
    ['Fighter', '', 'Fighter'],
    ['', 'Sam', 'Played by Sam'],
    ['', '', ''],
  ])('joins class %j and player %j', (className, player, expected) => {
    expect(memberSummary({ className, player }, playedBy, ' · ')).toBe(expected);
  });
});
