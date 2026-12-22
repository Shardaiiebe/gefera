import { describe, expect, it } from 'vitest';
import { passivePerception, SKILL_ABILITY, SKILL_IDS, skillBonus, skillBonusIfKnown } from './skills';

describe('SKILL_ABILITY', () => {
  it('lists the 18 SRD skills in alphabetical order', () => {
    expect(SKILL_IDS).toHaveLength(18);
    expect(SKILL_IDS).toEqual(SKILL_IDS.toSorted());
  });

  it('groups the skills by ability as in the SRD', () => {
    const byAbility = Object.groupBy(SKILL_IDS, (skill) => SKILL_ABILITY[skill]);
    expect(byAbility).toEqual({
      str: ['athletics'],
      dex: ['acrobatics', 'sleight-of-hand', 'stealth'],
      int: ['arcana', 'history', 'investigation', 'nature', 'religion'],
      wis: ['animal-handling', 'insight', 'medicine', 'perception', 'survival'],
      cha: ['deception', 'intimidation', 'performance', 'persuasion'],
    });
  });
});

describe('skillBonus', () => {
  it('is the modifier without proficiency', () => {
    expect(skillBonus(13, 'none', 3)).toBe(1);
  });

  it('adds the proficiency bonus once when proficient', () => {
    expect(skillBonus(13, 'proficient', 3)).toBe(4);
  });

  it('adds the proficiency bonus twice with expertise', () => {
    expect(skillBonus(13, 'expertise', 3)).toBe(7);
  });

  it('works with a negative modifier', () => {
    expect(skillBonus(8, 'expertise', 2)).toBe(3);
  });
});

describe('passivePerception', () => {
  it('is 10 plus the Perception bonus', () => {
    expect(passivePerception(skillBonus(10, 'none', 2))).toBe(10);
  });

  it('includes proficiency', () => {
    expect(passivePerception(skillBonus(14, 'proficient', 2))).toBe(14);
  });

  it('includes expertise', () => {
    expect(passivePerception(skillBonus(14, 'expertise', 2))).toBe(16);
  });

  it('goes below 10 with a negative bonus', () => {
    expect(passivePerception(skillBonus(7, 'none', 2))).toBe(8);
  });
});

describe('skillBonusIfKnown', () => {
  it('matches skillBonus when everything is known', () => {
    expect(skillBonusIfKnown(13, 'expertise', 3)).toBe(7);
    expect(skillBonusIfKnown(13, 'none', 3)).toBe(1);
  });

  it('is the modifier without proficiency, even without a proficiency bonus', () => {
    expect(skillBonusIfKnown(13, 'none', null)).toBe(1);
  });

  it('is null without a score, or when proficient without a proficiency bonus', () => {
    expect(skillBonusIfKnown(null, 'none', 2)).toBeNull();
    expect(skillBonusIfKnown(13, 'proficient', null)).toBeNull();
    expect(skillBonusIfKnown(13, 'expertise', null)).toBeNull();
  });
});
