import { describe, expect, it } from 'vitest';
import { CHARACTER_LIMITS } from '../character';
import type { Requirement } from '../effects';
import { PACK_LIMITS } from '../pack';
import { FEATURE_LEVEL } from '../packSchema';
import {
  blankRequirementForm,
  parseRequirementForm,
  REQUIREMENT_FIELDS,
  requirementFilled,
  requirementFormFrom,
  type RequirementForm,
} from './requirementForm';

function form(patch: Partial<RequirementForm> = {}): RequirementForm {
  return { ...blankRequirementForm(), ...patch };
}

const scores = (patch: Partial<RequirementForm['abilities']>) => ({ ...blankRequirementForm().abilities, ...patch });

describe('parseRequirementForm', () => {
  it('gives no requirement for an empty form', () => {
    expect(parseRequirementForm(form({ text: '  ' }), null)).toEqual({ ok: true, requirement: null });
  });

  it('makes every part that is filled in', () => {
    const full = form({
      level: '4',
      abilities: scores({ str: '13', cha: '11' }),
      anyAbility: scores({ int: '13', wis: '13' }),
      armor: 'medium',
      spellcaster: true,
      races: ['dwarf', 'hill-dwarf'],
      sizes: ['small'],
      features: ['fighting-style'],
      spells: ['eldritch-blast'],
      text: ' Trained by a smith ',
    });

    expect(parseRequirementForm(full, null)).toEqual({
      ok: true,
      requirement: {
        level: 4,
        features: ['fighting-style'],
        spells: ['eldritch-blast'],
        abilities: [
          { ability: 'str', min: 13 },
          { ability: 'cha', min: 11 },
        ],
        anyAbility: [
          { ability: 'int', min: 13 },
          { ability: 'wis', min: 13 },
        ],
        armor: 'medium',
        spellcaster: true,
        origin: { races: ['dwarf', 'hill-dwarf'], sizes: ['small'] },
        text: 'Trained by a smith',
      },
    });
  });

  it('makes an origin of sizes alone', () => {
    expect(parseRequirementForm(form({ sizes: ['small'] }), null)).toEqual({ ok: true, requirement: { origin: { sizes: ['small'] } } });
  });

  it('says why a level, a score or the text is refused', () => {
    const score = CHARACTER_LIMITS.abilityScore;
    expect(
      parseRequirementForm(
        form({
          level: String(FEATURE_LEVEL.max + 1),
          abilities: scores({ dex: String(score.max + 1) }),
          anyAbility: scores({ con: 'x', int: '12' }),
          text: 't'.repeat(PACK_LIMITS.textMaxLength + 1),
        }),
        null,
      ),
    ).toEqual({
      ok: false,
      issues: {
        requiresLevel: { kind: 'range', ...FEATURE_LEVEL },
        'requiresAll.dex': { kind: 'range', min: score.min, max: score.max },
        'requiresAny.con': { kind: 'range', min: score.min, max: score.max },
        'requiresAny.int': { kind: 'anyAbilityTwo' },
        requiresText: { kind: 'tooLong', max: PACK_LIMITS.textMaxLength },
      },
    });
  });

  it('keeps the stored order of abilities and sizes while the same ones are filled in', () => {
    const kept: Requirement = {
      abilities: [
        { ability: 'cha', min: 13 },
        { ability: 'str', min: 11 },
      ],
      anyAbility: [
        { ability: 'wis', min: 13 },
        { ability: 'int', min: 13 },
      ],
      origin: { sizes: ['medium', 'small'] },
    };
    const edited: RequirementForm = { ...requirementFormFrom(kept), abilities: scores({ str: '15', cha: '13' }), sizes: ['small', 'medium'] };

    expect(parseRequirementForm(edited, kept)).toEqual({
      ok: true,
      requirement: {
        abilities: [
          { ability: 'cha', min: 13 },
          { ability: 'str', min: 15 },
        ],
        anyAbility: kept.anyAbility,
        origin: { sizes: ['medium', 'small'] },
      },
    });
    expect(parseRequirementForm({ ...edited, abilities: scores({ str: '15', dex: '13' }), sizes: ['small'] }, kept)).toMatchObject({
      requirement: {
        abilities: [
          { ability: 'str', min: 15 },
          { ability: 'dex', min: 13 },
        ],
        origin: { sizes: ['small'] },
      },
    });
  });

  it('collapses an ability stored twice into its last minimum', () => {
    const kept: Requirement = {
      abilities: [
        { ability: 'str', min: 13 },
        { ability: 'cha', min: 11 },
        { ability: 'str', min: 15 },
      ],
    };

    expect(parseRequirementForm(requirementFormFrom(kept), kept)).toEqual({
      ok: true,
      requirement: {
        abilities: [
          { ability: 'str', min: 15 },
          { ability: 'cha', min: 11 },
        ],
      },
    });
  });

  it('needs two scores or more for any one of these', () => {
    expect(parseRequirementForm(form({ anyAbility: scores({ wis: '13' }) }), null)).toEqual({
      ok: false,
      issues: { 'requiresAny.wis': { kind: 'anyAbilityTwo' } },
    });
  });

  it('lists its fields in the order of the form', () => {
    expect(REQUIREMENT_FIELDS[0]).toBe('requiresLevel');
    expect(REQUIREMENT_FIELDS[1]).toBe('requiresAll.str');
    expect(REQUIREMENT_FIELDS[7]).toBe('requiresAny.str');
    expect(REQUIREMENT_FIELDS.at(-1)).toBe('requiresText');
  });
});

describe('requirementFormFrom', () => {
  it('starts blank without a requirement', () => {
    expect(requirementFormFrom(null)).toEqual(blankRequirementForm());
  });

  it('fills the form back from a requirement it made', () => {
    const filled = form({
      level: '8',
      abilities: scores({ dex: '13' }),
      anyAbility: scores({ int: '13', wis: '13' }),
      armor: 'light',
      spellcaster: true,
      races: ['elf'],
      sizes: ['small', 'medium'],
      features: ['rage'],
      spells: ['light'],
      text: 'Sworn to the forge',
    });
    const parsed = parseRequirementForm(filled, null);
    if (!parsed.ok) {
      throw new Error('The requirement did not parse.');
    }

    expect(requirementFormFrom(parsed.requirement)).toEqual(filled);
  });
});

describe('requirementFilled', () => {
  it('is not filled while every part is empty or blank', () => {
    expect(requirementFilled(form())).toBe(false);
    expect(requirementFilled(form({ level: ' ', abilities: scores({ str: ' ' }), text: '  ' }))).toBe(false);
  });

  it.each<[string, Partial<RequirementForm>]>([
    ['a level', { level: '4' }],
    ['a score of all', { abilities: scores({ str: '13' }) }],
    ['a score of any', { anyAbility: scores({ wis: '13' }) }],
    ['armour', { armor: 'light' }],
    ['spellcasting', { spellcaster: true }],
    ['a race', { races: ['elf'] }],
    ['a size', { sizes: ['small'] }],
    ['a feature', { features: ['rage'] }],
    ['a spell', { spells: ['light'] }],
    ['text', { text: 'Sworn to the forge' }],
  ])('is filled with %s', (_, patch) => {
    expect(requirementFilled(form(patch))).toBe(true);
  });
});
