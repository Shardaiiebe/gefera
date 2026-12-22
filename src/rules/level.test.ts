import { describe, expect, it } from 'vitest';
import { proficiencyBonus, proficiencyBonusIfKnown, totalLevel } from './level';

describe('totalLevel', () => {
  it('adds up the class levels', () => {
    expect(totalLevel([{ level: 3 }, { level: 2 }])).toBe(5);
  });

  it('is the level of a single class', () => {
    expect(totalLevel([{ level: 4 }])).toBe(4);
  });

  it('counts an empty level as 0', () => {
    expect(totalLevel([{ level: 3 }, { level: null }])).toBe(3);
    expect(totalLevel([{ level: null }])).toBe(0);
  });
});

describe('proficiencyBonus', () => {
  it.each([
    [1, 2],
    [4, 2],
    [5, 3],
    [8, 3],
    [9, 4],
    [12, 4],
    [13, 5],
    [16, 5],
    [17, 6],
    [20, 6],
  ])('gives level %i a bonus of +%i', (level, bonus) => {
    expect(proficiencyBonus(level)).toBe(bonus);
  });

  it.each([0, 21, -1, 1.5, Number.NaN])('rejects level %d', (level) => {
    expect(() => proficiencyBonus(level)).toThrow(RangeError);
  });
});

describe('proficiencyBonusIfKnown', () => {
  it('is the bonus for the total level, empty levels counting as 0', () => {
    expect(proficiencyBonusIfKnown([{ level: 3 }, { level: 2 }, { level: null }])).toBe(3);
    expect(proficiencyBonusIfKnown([{ level: 1 }])).toBe(2);
  });

  it('is null without any level', () => {
    expect(proficiencyBonusIfKnown([{ level: null }])).toBeNull();
    expect(proficiencyBonusIfKnown([])).toBeNull();
  });
});
