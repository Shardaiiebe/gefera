import { abilityModifier, type Ability } from './abilities';

// SRD 5.1, "Using Ability Scores": each skill and the ability it belongs to.
export const SKILL_ABILITY = {
  acrobatics: 'dex',
  'animal-handling': 'wis',
  arcana: 'int',
  athletics: 'str',
  deception: 'cha',
  history: 'int',
  insight: 'wis',
  intimidation: 'cha',
  investigation: 'int',
  medicine: 'wis',
  nature: 'int',
  perception: 'wis',
  performance: 'cha',
  persuasion: 'cha',
  religion: 'int',
  'sleight-of-hand': 'dex',
  stealth: 'dex',
  survival: 'wis',
} as const satisfies Record<string, Ability>;

export type SkillId = keyof typeof SKILL_ABILITY;

export const SKILL_IDS = Object.keys(SKILL_ABILITY) as readonly SkillId[];

export type SkillProficiency = 'none' | 'proficient' | 'expertise';

const PROFICIENCY_MULTIPLIER: Record<SkillProficiency, number> = { none: 0, proficient: 1, expertise: 2 };

export function proficiencyMultiplier(proficiency: SkillProficiency): number {
  return PROFICIENCY_MULTIPLIER[proficiency];
}

export function skillBonus(abilityScore: number, proficiency: SkillProficiency, proficiencyBonus: number): number {
  return abilityModifier(abilityScore) + proficiencyMultiplier(proficiency) * proficiencyBonus;
}

export function skillBonusIfKnown(
  abilityScore: number | null,
  proficiency: SkillProficiency,
  proficiencyBonus: number | null,
): number | null {
  if (abilityScore === null) {
    return null;
  }
  if (proficiency === 'none') {
    return abilityModifier(abilityScore);
  }
  return proficiencyBonus === null ? null : skillBonus(abilityScore, proficiency, proficiencyBonus);
}

export const PASSIVE_BASE = 10;

export function passivePerception(perceptionBonus: number): number {
  return PASSIVE_BASE + perceptionBonus;
}
