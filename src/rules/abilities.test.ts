import { describe, expect, it } from 'vitest';
import { abilityModifier, initiativeBonus, savingThrowBonus, savingThrowBonusIfKnown } from './abilities';

describe('abilityModifier', () => {
  it.each([
    [1, -5],
    [8, -1],
    [9, -1],
    [10, 0],
    [11, 0],
    [12, 1],
    [30, 10],
  ])('gives score %i a modifier of %i', (score, modifier) => {
    expect(abilityModifier(score)).toBe(modifier);
  });
});

describe('savingThrowBonus', () => {
  it('is the modifier without proficiency', () => {
    expect(savingThrowBonus(14, false, 3)).toBe(2);
  });

  it('adds the proficiency bonus when proficient', () => {
    expect(savingThrowBonus(14, true, 3)).toBe(5);
  });

  it('adds the proficiency bonus to a negative modifier', () => {
    expect(savingThrowBonus(9, true, 2)).toBe(1);
  });
});

describe('initiativeBonus', () => {
  it.each([
    [9, -1],
    [10, 0],
    [15, 2],
  ])('is the Dexterity modifier for %i', (score, bonus) => {
    expect(initiativeBonus(score)).toBe(bonus);
  });
});

describe('savingThrowBonusIfKnown', () => {
  it('matches savingThrowBonus when everything is known', () => {
    expect(savingThrowBonusIfKnown(14, true, 3)).toBe(5);
    expect(savingThrowBonusIfKnown(14, false, 3)).toBe(2);
  });

  it('is the modifier without proficiency, even without a proficiency bonus', () => {
    expect(savingThrowBonusIfKnown(14, false, null)).toBe(2);
  });

  it('is null without a score, or when proficient without a proficiency bonus', () => {
    expect(savingThrowBonusIfKnown(null, false, 3)).toBeNull();
    expect(savingThrowBonusIfKnown(14, true, null)).toBeNull();
  });
});
