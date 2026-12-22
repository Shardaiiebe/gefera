export const MIN_LEVEL = 1;
export const MAX_LEVEL = 20;

export function totalLevel(classes: readonly { level: number | null }[]): number {
  return classes.reduce((sum, characterClass) => sum + (characterClass.level ?? 0), 0);
}

export function proficiencyBonus(level: number): number {
  if (!Number.isInteger(level) || level < MIN_LEVEL || level > MAX_LEVEL) {
    throw new RangeError(`Level must be a whole number from ${String(MIN_LEVEL)} to ${String(MAX_LEVEL)}, got ${String(level)}.`);
  }
  return 2 + Math.floor((level - 1) / 4);
}

export function proficiencyBonusIfKnown(classes: readonly { level: number | null }[]): number | null {
  const level = totalLevel(classes);
  return level < MIN_LEVEL ? null : proficiencyBonus(level);
}
