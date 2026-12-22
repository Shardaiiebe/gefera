import type { Character } from '@/domain/character';

// SRD 5.1 page 102: the DC is 10 or half the damage taken, whichever is higher.
export function concentrationSaveDc(damage: number): number {
  return Math.max(10, Math.floor(damage / 2));
}

export function endedConcentration(
  before: Pick<Character, 'concentration'>,
  after: Pick<Character, 'concentration'>,
): string | null {
  return after.concentration === null ? before.concentration : null;
}
