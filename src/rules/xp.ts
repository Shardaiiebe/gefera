import { MAX_LEVEL, MIN_LEVEL } from './level';

// PHB 2014 p. 15, Character Advancement: the XP each level needs, index = level − 1.
export const XP_FOR_LEVEL: readonly number[] = [
  0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000,
  265000, 305000, 355000,
];

export function levelForXp(xp: number): number {
  const reached = XP_FOR_LEVEL.filter((needed) => xp >= needed).length;
  return Math.max(MIN_LEVEL, reached);
}

export function xpToNextLevel(level: number): number | null {
  if (level >= MAX_LEVEL) {
    return null;
  }
  return XP_FOR_LEVEL[Math.max(level, 0)] ?? null;
}
