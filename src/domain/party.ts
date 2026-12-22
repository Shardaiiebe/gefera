import type { Condition } from '@/rules/conditions';
import type { HitPointDirection } from '@/rules/hitPoints';
import { CHARACTER_LIMITS, type Range } from './character';
import type { Name } from './name';

export interface PartyMember {
  id: string;
  campaignId: string;
  name: string;
  className: string;
  player: string;
  hitPoints: { current: number | null; max: number | null };
  armorClass: number | null;
  conditions: Condition[];
  createdAt: number;
  updatedAt: number;
}

export type PartyMemberV1 = Omit<PartyMember, 'conditions'>;

export function upgradePartyMemberV1(row: PartyMemberV1 & Partial<Pick<PartyMember, 'conditions'>>): PartyMember {
  return { ...row, conditions: row.conditions ?? [] };
}

export const PARTY_LIMITS = {
  classNameMaxLength: 100,
  playerMaxLength: 100,
  hitPoints: { current: CHARACTER_LIMITS.hitPoints.current, max: CHARACTER_LIMITS.hitPoints.max },
  armorClass: CHARACTER_LIMITS.armorClass,
} as const satisfies {
  classNameMaxLength: number;
  playerMaxLength: number;
  hitPoints: { current: Range; max: Range };
  armorClass: Range;
};

export type PartyMemberChange =
  | { field: 'name'; value: Name }
  | { field: 'className' | 'player'; value: string }
  | { field: 'hitPoints'; part: 'current' | 'max'; value: number | null }
  | { field: 'armorClass'; value: number | null };

export function newPartyMember({
  id,
  campaignId,
  name,
  now,
}: {
  id: string;
  campaignId: string;
  name: Name;
  now: number;
}): PartyMember {
  return {
    id,
    campaignId,
    name,
    className: '',
    player: '',
    hitPoints: { current: null, max: null },
    armorClass: null,
    conditions: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function applyPartyMemberChange(member: PartyMember, change: PartyMemberChange, now: number): PartyMember {
  switch (change.field) {
    case 'name':
    case 'className':
    case 'player':
    case 'armorClass':
      return { ...member, [change.field]: change.value, updatedAt: now };
    case 'hitPoints':
      return { ...member, hitPoints: { ...member.hitPoints, [change.part]: change.value }, updatedAt: now };
    default:
      throw new Error(`Unhandled party member change: ${JSON.stringify(change satisfies never)}`);
  }
}

export interface PartyMemberFields {
  name: Name;
  className: string;
  player: string;
  hitPoints: PartyMember['hitPoints'];
  armorClass: number | null;
}

export function withPartyMemberFields(member: PartyMember, fields: PartyMemberFields, now: number): PartyMember | null {
  const unchanged =
    member.name === fields.name &&
    member.className === fields.className &&
    member.player === fields.player &&
    member.hitPoints.current === fields.hitPoints.current &&
    member.hitPoints.max === fields.hitPoints.max &&
    member.armorClass === fields.armorClass;
  return unchanged ? null : { ...member, ...fields, hitPoints: { ...fields.hitPoints }, updatedAt: now };
}

// The new current HP, or null when it is unknown or can't move that way. A current HP above a lowered max can still
// go down.
export function adjustHitPoints(
  hitPoints: PartyMember['hitPoints'],
  direction: HitPointDirection,
  amount: number,
): number | null {
  const { current, max } = hitPoints;
  if (current === null) {
    return null;
  }
  if (direction === 'heal') {
    const cap = max ?? PARTY_LIMITS.hitPoints.current.max;
    return current < cap ? Math.min(cap, current + amount) : null;
  }
  return current > 0 ? Math.max(0, current - amount) : null;
}
