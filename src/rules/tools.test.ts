import { describe, expect, it } from 'vitest';
import { toolBonus, toolBonusText } from './tools';

const scores = { str: 8, dex: 16, con: 12, int: 10, wis: 7, cha: 13 };
const unknownDex = { ...scores, dex: null };

describe('toolBonus', () => {
  it('is the proficiency bonus when proficient without an ability', () => {
    expect(toolBonus({ proficiency: 'proficient', ability: null }, scores, 3)).toBe(3);
  });

  it('is twice the proficiency bonus with expertise without an ability', () => {
    expect(toolBonus({ proficiency: 'expertise', ability: null }, scores, 3)).toBe(6);
  });

  it('adds the modifier of the ability', () => {
    expect(toolBonus({ proficiency: 'proficient', ability: 'dex' }, scores, 2)).toBe(5);
    expect(toolBonus({ proficiency: 'expertise', ability: 'dex' }, scores, 2)).toBe(7);
  });

  it('can be lowered by a negative modifier', () => {
    expect(toolBonus({ proficiency: 'proficient', ability: 'wis' }, scores, 2)).toBe(0);
    expect(toolBonus({ proficiency: 'proficient', ability: 'str' }, scores, 2)).toBe(1);
  });

  it('is unknown while the proficiency bonus is unknown', () => {
    expect(toolBonus({ proficiency: 'expertise', ability: null }, scores, null)).toBeNull();
  });

  it('is unknown while the score of its ability is unknown', () => {
    expect(toolBonus({ proficiency: 'proficient', ability: 'dex' }, unknownDex, 2)).toBeNull();
  });

  it('ignores an unknown score of another ability', () => {
    expect(toolBonus({ proficiency: 'proficient', ability: 'cha' }, unknownDex, 2)).toBe(3);
    expect(toolBonus({ proficiency: 'proficient', ability: null }, unknownDex, 2)).toBe(2);
  });
});

describe('toolBonusText', () => {
  it('shows the bonus with its sign', () => {
    expect(toolBonusText({ proficiency: 'proficient', ability: null }, scores, 2)).toBe('+2');
    expect(toolBonusText({ proficiency: 'expertise', ability: 'dex' }, scores, 2)).toBe('+7');
    expect(toolBonusText({ proficiency: 'proficient', ability: 'wis' }, { ...scores, wis: 3 }, 2)).toBe('-2');
  });

  it('is empty while the bonus is unknown', () => {
    expect(toolBonusText({ proficiency: 'expertise', ability: null }, scores, null)).toBeNull();
    expect(toolBonusText({ proficiency: 'expertise', ability: 'dex' }, unknownDex, 2)).toBeNull();
  });
});
