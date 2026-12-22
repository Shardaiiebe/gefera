import type { Character } from '@/domain/character';
import { PLAY_LIMITS, type DeathSaves, type PlayResult } from '@/domain/play';
import { heal } from './hitPoints';

export type DeathSaveKind = 'success' | 'failure';

export type DeathSaveStatus = 'dying' | 'stable' | 'dead';

const MOST = PLAY_LIMITS.deathSaves.max;

// SRD 5.1 page 98: three successes make a creature stable, three failures kill it.
export function deathSaveStatus(saves: DeathSaves): DeathSaveStatus {
  if (saves.failures >= MOST) {
    return 'dead';
  }
  return saves.successes >= MOST ? 'stable' : 'dying';
}

// Damage to a stable creature makes it dying again, with the counts reset (SRD 5.1 page 98).
export function markedDeathSaves(saves: DeathSaves, kind: DeathSaveKind, count: 1 | 2): DeathSaves {
  if (kind === 'failure' && deathSaveStatus(saves) === 'stable') {
    return { successes: 0, failures: count };
  }
  return kind === 'success'
    ? { ...saves, successes: Math.min(MOST, saves.successes + count) }
    : { ...saves, failures: Math.min(MOST, saves.failures + count) };
}

export function markDeathSave(character: Character, kind: DeathSaveKind, count: 1 | 2): PlayResult<'hasHitPoints'> {
  if (character.hitPoints.current > 0) {
    return { ok: false, reason: 'hasHitPoints' };
  }
  return { ok: true, character: { ...character, deathSaves: markedDeathSaves(character.deathSaves, kind, count) } };
}

export type DeathSaveRoll = 'success' | 'failure' | 'twoFailures' | 'oneHitPoint';

// SRD 5.1 Death Saving Throws: "Roll a d20. If the roll is 10 or higher, you succeed. Otherwise, you fail." and
// "When you make a death saving throw and roll a 1 on the d20, it counts as two failures. If you roll a 20 on the
// d20, you regain 1 hit point." `total` holds the bonuses to every save; `natural` is the d20 that counts.
export function deathSaveRoll(total: number, natural: 20 | 1 | null): DeathSaveRoll {
  if (natural === 20) {
    return 'oneHitPoint';
  }
  if (natural === 1) {
    return 'twoFailures';
  }
  return total >= 10 ? 'success' : 'failure';
}

export type RolledDeathSave =
  | { ok: true; character: Character; roll: DeathSaveRoll }
  | { ok: false; reason: 'hasHitPoints' | 'notDying' };

// Only a dying creature rolls: "A stable creature doesn't make death saving throws" (SRD 5.1, Stabilizing a
// Creature). The hit point heals, which resets the saves.
export function rollDeathSave(character: Character, total: number, natural: 20 | 1 | null): RolledDeathSave {
  if (character.hitPoints.current > 0) {
    return { ok: false, reason: 'hasHitPoints' };
  }
  if (deathSaveStatus(character.deathSaves) !== 'dying') {
    return { ok: false, reason: 'notDying' };
  }
  const roll = deathSaveRoll(total, natural);
  if (roll === 'oneHitPoint') {
    return { ok: true, character: heal(character, 1), roll };
  }
  const saves = character.deathSaves;
  const deathSaves =
    roll === 'success' ? markedDeathSaves(saves, 'success', 1) : markedDeathSaves(saves, 'failure', roll === 'twoFailures' ? 2 : 1);
  return { ok: true, character: { ...character, deathSaves }, roll };
}
