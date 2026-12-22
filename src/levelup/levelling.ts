import { CHARACTER_LIMITS, type Character } from '@/domain/character';
import { MAX_LEVEL } from '@/rules/level';
import { levelForXp, xpToNextLevel } from '@/rules/xp';

export interface XpStatus {
  xp: number;
  // The XP the next level needs, null at level 20.
  next: number | null;
  nextLevel: number;
  due: boolean;
}

export function xpStatus(xp: number, level: number): XpStatus {
  return { xp, next: xpToNextLevel(level), nextLevel: level + 1, due: level < MAX_LEVEL && levelForXp(xp) > level };
}

export function withAddedXp(xp: number, amount: number): number {
  return Math.min(CHARACTER_LIMITS.xp.max, xp + amount);
}

export function canLevelUp(level: number): boolean {
  return level < MAX_LEVEL;
}

// The level a chain of level-ups still has to reach (creation's starting level, D12), or null when it is reached.
export function chainTarget(levelUpTo: number | null, level: number): number | null {
  return levelUpTo !== null && levelUpTo > level ? levelUpTo : null;
}

// A level-up stamps the character with exactly its own time, so any other stamp means something else changed since.
export function changedSinceLevelUp({ updatedAt, lastLevelUp }: Pick<Character, 'updatedAt' | 'lastLevelUp'>): boolean {
  return lastLevelUp !== null && updatedAt !== lastLevelUp.at;
}
