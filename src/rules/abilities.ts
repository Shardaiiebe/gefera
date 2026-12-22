export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;

export type Ability = (typeof ABILITIES)[number];

export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function savingThrowBonus(score: number, proficient: boolean, proficiencyBonus: number): number {
  return abilityModifier(score) + (proficient ? proficiencyBonus : 0);
}

export function savingThrowBonusIfKnown(
  score: number | null,
  proficient: boolean,
  proficiencyBonus: number | null,
): number | null {
  if (score === null) {
    return null;
  }
  if (!proficient) {
    return abilityModifier(score);
  }
  return proficiencyBonus === null ? null : savingThrowBonus(score, true, proficiencyBonus);
}

export function initiativeBonus(dexterityScore: number): number {
  return abilityModifier(dexterityScore);
}
