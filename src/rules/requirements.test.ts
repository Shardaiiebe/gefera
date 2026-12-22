import { describe, expect, it } from 'vitest';
import { requirementMet, unmetRequirement, type RequirementContext } from './requirements';

const context: RequirementContext = {
  level: 4,
  features: new Set(['pact-of-the-blade']),
  spells: new Set(['eldritch-blast']),
  scores: { str: 10, dex: 14, con: 12, int: 13, wis: 8, cha: 16 },
  armor: ['light', 'Medium armour'],
  caster: true,
  races: new Set(['elf', 'hollow-elf']),
  size: 'medium',
};

describe('requirementMet', () => {
  it('holds without a requirement and when every part holds', () => {
    expect(requirementMet(null, context)).toBe(true);
    expect(
      requirementMet(
        { level: 4, features: ['pact-of-the-blade'], spells: ['eldritch-blast'], abilities: [{ ability: 'cha', min: 13 }], text: 'A pact' },
        context,
      ),
    ).toBe(true);
    expect(requirementMet({ level: 5 }, context)).toBe(false);
  });

  it('needs one of the abilities for anyAbility, all of them for abilities', () => {
    const intOrWis = [
      { ability: 'int', min: 13 },
      { ability: 'wis', min: 13 },
    ] as const;
    expect(requirementMet({ anyAbility: [...intOrWis] }, context)).toBe(true);
    expect(requirementMet({ abilities: [...intOrWis] }, context)).toBe(false);
    expect(requirementMet({ anyAbility: [...intOrWis] }, { ...context, scores: { ...context.scores, int: 12 } })).toBe(false);
  });

  it('needs the armour proficiency and the ability to cast a spell', () => {
    expect(requirementMet({ armor: 'medium' }, context)).toBe(true);
    expect(requirementMet({ armor: 'heavy' }, context)).toBe(false);
    expect(requirementMet({ armor: 'heavy' }, { ...context, armor: ['All armor'] })).toBe(true);
    expect(requirementMet({ spellcaster: true }, context)).toBe(true);
    expect(requirementMet({ spellcaster: true }, { ...context, caster: false })).toBe(false);
  });

  it('needs the race or subrace, or the size, for an origin', () => {
    expect(requirementMet({ origin: { races: ['half-elf', 'elf'] } }, context)).toBe(true);
    expect(requirementMet({ origin: { races: ['hollow-elf'] } }, context)).toBe(true);
    expect(requirementMet({ origin: { races: ['dwarf'] } }, context)).toBe(false);
    expect(requirementMet({ origin: { races: ['dwarf'], sizes: ['small'] } }, { ...context, size: 'small' })).toBe(true);
    expect(requirementMet({ origin: { races: ['dwarf'], sizes: ['small'] } }, context)).toBe(false);
    expect(requirementMet({ origin: { sizes: ['small'] } }, { ...context, size: null })).toBe(false);
  });
});

describe('unmetRequirement', () => {
  it('keeps only the parts that fail, and is null when all hold', () => {
    expect(unmetRequirement(null, context)).toBeNull();
    expect(unmetRequirement({ level: 4, features: ['pact-of-the-blade'], text: 'A pact' }, context)).toBeNull();
    expect(
      unmetRequirement(
        { level: 5, features: ['pact-of-the-blade', 'pact-of-the-tome'], spells: ['eldritch-blast'], abilities: [{ ability: 'cha', min: 13 }, { ability: 'str', min: 13 }] },
        context,
      ),
    ).toEqual({ level: 5, features: ['pact-of-the-tome'], abilities: [{ ability: 'str', min: 13 }] });
    expect(unmetRequirement({ armor: 'heavy', spellcaster: true, origin: { races: ['dwarf'] } }, { ...context, caster: false })).toEqual({
      armor: 'heavy',
      spellcaster: true,
      origin: { races: ['dwarf'] },
    });
  });
});
