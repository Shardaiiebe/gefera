import type { Range } from '@/domain/character';
import { HIT_DICE, PLAY_LIMITS, totalHitDice, type DeathSaves, type HitDie, type SlotCount } from '@/domain/play';
import { deathSaveStatus, type DeathSaveKind } from '@/rules/deathSaves';

export interface HitDiceLine {
  die: HitDie;
  left: number;
  max: number;
}

export function hitDiceLines(hitDice: Readonly<Record<HitDie, SlotCount>>): HitDiceLine[] {
  return HIT_DICE.filter((die) => hitDice[die].max > 0).map((die) => ({
    die,
    left: hitDice[die].max - hitDice[die].used,
    max: hitDice[die].max,
  }));
}

export function hitDiceLeft(hitDice: Readonly<Record<HitDie, SlotCount>>): number {
  return HIT_DICE.reduce((left, die) => left + hitDice[die].max - hitDice[die].used, 0);
}

// The other dice already take part of the total.
export function hitDiceMaxRange(hitDice: Readonly<Record<HitDie, SlotCount>>, die: HitDie): Range {
  const others = totalHitDice(hitDice) - hitDice[die].max;
  return {
    min: PLAY_LIMITS.hitDiceMax.min,
    max: Math.max(0, Math.min(PLAY_LIMITS.hitDiceMax.max, PLAY_LIMITS.hitDiceTotalMax - others)),
  };
}

// A failure on a stable creature still counts: it makes it dying again.
export function deathSaveOff(saves: DeathSaves, kind: DeathSaveKind): boolean {
  const status = deathSaveStatus(saves);
  return kind === 'success' ? status !== 'dying' : status === 'dead';
}
