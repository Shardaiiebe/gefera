import type { Character, HitPoints, Range } from '@/domain/character';
import { settledDeathSaves } from '@/domain/play';
import { concentrationSaveDc } from './concentration';

export type HitPointDirection = 'damage' | 'heal';

export const HIT_POINT_AMOUNT: Range = { min: 1, max: 999 };

// SRD 5.1, Combat, Damage and Healing, Temporary Hit Points: damage takes temporary hit points first.
export function applyDamage(hitPoints: HitPoints, amount: number): HitPoints {
  const fromTemporary = Math.min(hitPoints.temporary, amount);
  return {
    ...hitPoints,
    current: Math.max(0, hitPoints.current - (amount - fromTemporary)),
    temporary: hitPoints.temporary - fromTemporary,
  };
}

// SRD 5.1, Combat, Damage and Healing, Healing: hit points can't go above the maximum. A current HP above a lowered
// maximum stays where it is.
export function applyHealing(hitPoints: HitPoints, amount: number): HitPoints {
  const { current, max } = hitPoints;
  return { ...hitPoints, current: Math.max(current, Math.min(max, current + amount)) };
}

export function applyHitPoints(hitPoints: HitPoints, direction: HitPointDirection, amount: number): HitPoints {
  return direction === 'damage' ? applyDamage(hitPoints, amount) : applyHealing(hitPoints, amount);
}

// Hit points written against an earlier maximum, read against the maximum now: a rise heals by the gain, as a level-up
// does, and a drop holds current HP to the new maximum.
export function withMaxHitPoints(hitPoints: HitPoints, max: number): HitPoints {
  const gained = Math.max(0, max - hitPoints.max);
  return { current: Math.min(max, hitPoints.current + gained), max, temporary: hitPoints.temporary };
}

export function canApplyHitPoints(hitPoints: HitPoints, direction: HitPointDirection): boolean {
  return direction === 'damage' ? hitPoints.current > 0 || hitPoints.temporary > 0 : hitPoints.current < hitPoints.max;
}

export interface DamageResult {
  character: Character;
  concentrationDc: number | null;
}

// Concentration ends at 0 HP; otherwise the save DC counts the whole damage, temporary HP included.
export function damage(character: Character, amount: number): DamageResult {
  const hitPoints = applyDamage(character.hitPoints, amount);
  const concentrating = character.concentration !== null;
  const ends = concentrating && hitPoints.current === 0;
  return {
    character: { ...character, hitPoints, concentration: ends ? null : character.concentration },
    concentrationDc: concentrating && !ends ? concentrationSaveDc(amount) : null,
  };
}

export function heal(character: Character, amount: number): Character {
  const hitPoints = applyHealing(character.hitPoints, amount);
  return { ...character, hitPoints, deathSaves: settledDeathSaves(hitPoints, character.deathSaves) };
}
