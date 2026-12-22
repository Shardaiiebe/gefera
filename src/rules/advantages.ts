import type { AdvantageKind, AdvantageOn, Effect, WeaponScope } from '@/domain/effects';
import type { Ability } from './abilities';
import { matchKey, type SheetSource } from './deriveSources';
import { SKILL_ABILITY, type SkillId } from './skills';

// What an advantage or disadvantage is on. `against` is the book's condition as text, null when it always holds.
export interface AdvantageMarker {
  kind: AdvantageKind;
  on: AdvantageOn;
  ability: Ability | null;
  skill: SkillId | null;
  weapon: WeaponScope | null;
  against: string | null;
}

export interface DerivedAdvantage extends AdvantageMarker {
  source: SheetSource;
}

type AdvantageEffect = Extract<Effect, { kind: AdvantageKind }>;

export function isAdvantageEffect(effect: Effect): effect is AdvantageEffect {
  return effect.kind === 'advantage' || effect.kind === 'disadvantage';
}

export function markerOf(effect: AdvantageEffect): AdvantageMarker {
  return {
    kind: effect.kind,
    on: effect.on,
    ability: effect.ability ?? null,
    skill: effect.skill ?? null,
    weapon: effect.weapon ?? null,
    against: effect.against ?? null,
  };
}

// A `thisItem` marker holds for the attacks made with the item that is its source.
type SourcedMarker = AdvantageMarker & { source?: { id: string } };

// Two `thisItem` markers are the same only from the same item, so each copy of a weapon keeps its own.
export function sameMarker(one: SourcedMarker, other: SourcedMarker): boolean {
  return (
    one.kind === other.kind &&
    one.on === other.on &&
    one.ability === other.ability &&
    one.skill === other.skill &&
    one.weapon === other.weapon &&
    (one.weapon !== 'thisItem' || one.source?.id === other.source?.id) &&
    matchKey(one.against ?? '') === matchKey(other.against ?? '')
  );
}

// Each marker once, from the first source that gives it, as resistances are listed.
export function withoutRepeatedMarkers<T extends SourcedMarker>(markers: readonly T[]): T[] {
  return markers.filter((marker, index) => markers.findIndex((held) => sameMarker(held, marker)) === index);
}

// The roll a marker can be on. A tool check is a check with its ability, or with none. Initiative is a Dexterity check.
// A weapon attack has the scopes it matched and its item, a spell attack no weapon.
export type MarkerTarget =
  | { on: 'check'; ability: Ability | null }
  | { on: 'skill'; skill: SkillId }
  | { on: 'save'; ability: Ability }
  | { on: 'deathSave' }
  | { on: 'initiative' }
  | { on: 'attack'; weapon: { scopes: readonly WeaponScope[]; itemId: string | null } | null };

export const SPELL_ATTACK_TARGET: MarkerTarget = { on: 'attack', weapon: null };

export interface RollMarkers<T> {
  always: T[];
  conditional: T[];
}

function isOnAttack(marker: SourcedMarker, weapon: Extract<MarkerTarget, { on: 'attack' }>['weapon']): boolean {
  if (marker.on !== 'attack') {
    return false;
  }
  if (marker.weapon === null || weapon === null) {
    return marker.weapon === null;
  }
  return marker.weapon === 'thisItem' ? marker.source?.id === weapon.itemId : weapon.scopes.includes(marker.weapon);
}

function isOn(marker: SourcedMarker, target: MarkerTarget): boolean {
  const onCheck = (ability: Ability | null) => marker.on === 'check' && (marker.ability === null || marker.ability === ability);
  switch (target.on) {
    case 'check':
      return onCheck(target.ability);
    case 'skill':
      return (marker.on === 'skill' && marker.skill === target.skill) || onCheck(SKILL_ABILITY[target.skill]);
    case 'save':
      return marker.on === 'save' && (marker.ability === null || marker.ability === target.ability);
    // SRD 5.1, Death Saving Throws: it "isn't tied to any ability score", aided by "features that improve your
    // chances of succeeding on a saving throw".
    case 'deathSave':
      return marker.on === 'deathSave' || (marker.on === 'save' && marker.ability === null);
    case 'initiative':
      return marker.on === 'initiative' || onCheck('dex');
    case 'attack':
      return isOnAttack(marker, target.weapon);
  }
}

// The markers on one roll: those that always hold, and those with a condition the player judges.
export function rollMarkers<T extends SourcedMarker>(markers: readonly T[], target: MarkerTarget): RollMarkers<T> {
  const on = markers.filter((marker) => isOn(marker, target));
  return { always: on.filter((marker) => marker.against === null), conditional: on.filter((marker) => marker.against !== null) };
}

// The markers that always hold on a skill's checks: the skill's own and those on checks of its ability or of any.
export function skillMarkers<T extends AdvantageMarker>(markers: readonly T[], skill: SkillId): T[] {
  return rollMarkers(markers, { on: 'skill', skill }).always;
}

// The markers that always hold on an ability's saving throws.
export function saveMarkers<T extends AdvantageMarker>(markers: readonly T[], ability: Ability): T[] {
  return rollMarkers(markers, { on: 'save', ability }).always;
}
