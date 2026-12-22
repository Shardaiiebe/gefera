import { describe, expect, it } from 'vitest';
import { levelForXp, XP_FOR_LEVEL, xpToNextLevel } from './xp';

describe('XP_FOR_LEVEL', () => {
  it('has twenty rising entries from 0 to 355,000', () => {
    expect(XP_FOR_LEVEL).toHaveLength(20);
    expect(XP_FOR_LEVEL[0]).toBe(0);
    expect(XP_FOR_LEVEL[19]).toBe(355000);
    expect(XP_FOR_LEVEL.every((xp, index) => index === 0 || xp > (XP_FOR_LEVEL[index - 1] ?? 0))).toBe(true);
  });
});

describe('levelForXp', () => {
  it.each([
    [0, 1],
    [299, 1],
    [300, 2],
    [2700, 4],
    [6499, 4],
    [6500, 5],
    [354999, 19],
    [355000, 20],
    [999999, 20],
  ])('%i XP is level %i', (xp, level) => {
    expect(levelForXp(xp)).toBe(level);
  });

  it('is level 1 below 0 XP', () => {
    expect(levelForXp(-5)).toBe(1);
  });
});

describe('xpToNextLevel', () => {
  it('is the XP the next level needs', () => {
    expect(xpToNextLevel(4)).toBe(6500);
    expect(xpToNextLevel(1)).toBe(300);
    expect(xpToNextLevel(19)).toBe(355000);
  });

  it('is 0 for a character without a level yet', () => {
    expect(xpToNextLevel(0)).toBe(0);
  });

  it('is null at level 20', () => {
    expect(xpToNextLevel(20)).toBeNull();
  });
});
