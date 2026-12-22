import { CHARACTER_LIMITS } from '@/domain/character';
import type { HitDie } from '@/domain/play';

export type LevelHitPoints = { kind: 'max' } | { kind: 'average' } | { kind: 'rolled'; roll: number };

export interface HitPointLevel {
  characterLevel: number;
  die: HitDie;
  hitPoints: LevelHitPoints;
}

export interface HitPointPart {
  level: number;
  die: HitDie;
  gained: number;
}

const DIE_SIZE: Record<HitDie, number> = { d6: 6, d8: 8, d10: 10, d12: 12 };

export function hitDieSize(die: HitDie): number {
  return DIE_SIZE[die];
}

// PHB 2014 p. 15, Beyond 1st Level: the fixed value is the die's average, rounded up.
export function hitDieAverage(die: HitDie): number {
  return DIE_SIZE[die] / 2 + 1;
}

// SRD 5.1, each class's Hit Points at 1st Level: the die's maximum, whatever is stored for that level.
function dieResult(characterLevel: number, die: HitDie, hitPoints: LevelHitPoints): number {
  if (characterLevel <= 1) {
    return hitDieSize(die);
  }
  switch (hitPoints.kind) {
    case 'max':
      return hitDieSize(die);
    case 'average':
      return hitDieAverage(die);
    case 'rolled':
      return Math.min(hitDieSize(die), Math.max(1, hitPoints.roll));
  }
}

// The Constitution modifier counts at every level, so a change applies to all of them. The 2014 rules set no
// minimum per level.
export function hitPointParts(levels: readonly HitPointLevel[], constitutionModifier: number): HitPointPart[] {
  return [...levels]
    .sort((a, b) => a.characterLevel - b.characterLevel)
    .map(({ characterLevel, die, hitPoints }) => ({
      level: characterLevel,
      die,
      gained: dieResult(characterLevel, die, hitPoints) + constitutionModifier,
    }));
}

export function maxHitPoints(levels: readonly HitPointLevel[], constitutionModifier: number, bonus: number): number {
  const total = hitPointParts(levels, constitutionModifier).reduce((sum, part) => sum + part.gained, bonus);
  const { min, max } = CHARACTER_LIMITS.hitPoints.max;
  return Math.min(max, Math.max(min, total));
}
