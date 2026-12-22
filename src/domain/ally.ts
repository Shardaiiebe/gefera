import type { Condition } from '@/rules/conditions';
import { CHARACTER_LIMITS, type HitPoints, type Range } from './character';
import type { Name } from './name';

export interface AllyAttack {
  name: string;
  toHit: number | null;
  damage: string;
}

export interface Ally {
  id: string;
  campaignId: string;
  name: string;
  hitPoints: HitPoints;
  armorClass: number;
  speed: string;
  initiativeBonus: number;
  attacks: AllyAttack[];
  about: string;
  conditions: Condition[];
  setAside: boolean;
  createdAt: number;
  updatedAt: number;
}

export const ALLY_LIMITS = {
  hitPoints: CHARACTER_LIMITS.hitPoints,
  armorClass: CHARACTER_LIMITS.armorClass,
  speedMaxLength: 100,
  initiativeBonus: { min: -10, max: 20 },
  attacksMax: 20,
  attackNameMaxLength: 100,
  toHit: { min: -10, max: 30 },
  damageMaxLength: 100,
  aboutMaxLength: 2000,
} as const satisfies {
  hitPoints: Record<keyof HitPoints, Range>;
  armorClass: Range;
  speedMaxLength: number;
  initiativeBonus: Range;
  attacksMax: number;
  attackNameMaxLength: number;
  toHit: Range;
  damageMaxLength: number;
  aboutMaxLength: number;
};

export interface AllyFields {
  name: Name;
  maxHitPoints: number;
  armorClass: number;
  speed: string;
  initiativeBonus: number;
  attacks: readonly AllyAttack[];
  about: string;
}

export function newAlly({
  id,
  campaignId,
  fields,
  now,
}: {
  id: string;
  campaignId: string;
  fields: AllyFields;
  now: number;
}): Ally {
  return {
    id,
    campaignId,
    name: fields.name,
    hitPoints: { current: fields.maxHitPoints, max: fields.maxHitPoints, temporary: 0 },
    armorClass: fields.armorClass,
    speed: fields.speed,
    initiativeBonus: fields.initiativeBonus,
    attacks: fields.attacks.map((attack) => ({ ...attack })),
    about: fields.about,
    conditions: [],
    setAside: false,
    createdAt: now,
    updatedAt: now,
  };
}

function sameAttacks(a: readonly AllyAttack[], b: readonly AllyAttack[]): boolean {
  return (
    a.length === b.length &&
    a.every((attack, index) => {
      const other = b[index];
      return (
        other !== undefined &&
        attack.name === other.name &&
        attack.toHit === other.toHit &&
        attack.damage === other.damage
      );
    })
  );
}

// Current HP above a lowered maximum stays where it is, as on a character.
export function withAllyFields(ally: Ally, fields: AllyFields, now: number): Ally | null {
  const unchanged =
    ally.name === fields.name &&
    ally.hitPoints.max === fields.maxHitPoints &&
    ally.armorClass === fields.armorClass &&
    ally.speed === fields.speed &&
    ally.initiativeBonus === fields.initiativeBonus &&
    sameAttacks(ally.attacks, fields.attacks) &&
    ally.about === fields.about;
  if (unchanged) {
    return null;
  }
  return {
    ...ally,
    name: fields.name,
    hitPoints: { ...ally.hitPoints, max: fields.maxHitPoints },
    armorClass: fields.armorClass,
    speed: fields.speed,
    initiativeBonus: fields.initiativeBonus,
    attacks: fields.attacks.map((attack) => ({ ...attack })),
    about: fields.about,
    updatedAt: now,
  };
}
