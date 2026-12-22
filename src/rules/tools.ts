import { abilityModifier, type Ability } from './abilities';
import { formatBonus } from './format';
import { proficiencyMultiplier, type SkillProficiency } from './skills';

export type ToolProficiencyLevel = Exclude<SkillProficiency, 'none'>;

export interface ToolCheck {
  proficiency: ToolProficiencyLevel;
  ability: Ability | null;
}

export function toolBonus(
  { proficiency, ability }: ToolCheck,
  abilityScores: Readonly<Record<Ability, number | null>>,
  proficiencyBonus: number | null,
): number | null {
  if (proficiencyBonus === null) {
    return null;
  }
  const fromProficiency = proficiencyMultiplier(proficiency) * proficiencyBonus;
  if (ability === null) {
    return fromProficiency;
  }
  const score = abilityScores[ability];
  return score === null ? null : abilityModifier(score) + fromProficiency;
}

export function toolBonusText(
  tool: ToolCheck,
  abilityScores: Readonly<Record<Ability, number | null>>,
  proficiencyBonus: number | null,
): string | null {
  const bonus = toolBonus(tool, abilityScores, proficiencyBonus);
  return bonus === null ? null : formatBonus(bonus);
}
