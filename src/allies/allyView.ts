import type { AllyAttack } from '@/domain/ally';
import type { HitPoints } from '@/domain/character';
import { formatBonus } from '@/rules/format';

export function splitSetAside<T extends { setAside: boolean }>(allies: readonly T[]): { active: T[]; setAside: T[] } {
  return {
    active: allies.filter((ally) => !ally.setAside),
    setAside: allies.filter((ally) => ally.setAside),
  };
}

export function hitPointsLine(
  hitPoints: HitPoints,
  text: { plain: (hitPoints: HitPoints) => string; withTemporary: (hitPoints: HitPoints) => string },
): string {
  return hitPoints.temporary > 0 ? text.withTemporary(hitPoints) : text.plain(hitPoints);
}

export function attackDetails(attack: AllyAttack, toHit: (bonus: string) => string, separator: string): string {
  return [attack.toHit === null ? '' : toHit(formatBonus(attack.toHit)), attack.damage]
    .filter((part) => part !== '')
    .join(separator);
}
