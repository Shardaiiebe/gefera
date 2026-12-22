import type { Character } from '@/domain/character';
import type { SlotKind } from '@/domain/effects';
import { extraSlotsAt, PLAY_LIMITS, slotAt, slotsLeftAt, SPELL_LEVELS, type PlayResult, type Resource } from '@/domain/play';
import { resourceLeft, spendCosts } from './resources';
import { expendSlot } from './spellcasting';

// A line's regain with its values at the character's level and its resources as keys. `maxLevel` is already capped by
// the price table; `rolled` is the die the player rolls for the highest level, which `maxLevel` then caps too.
export type LineRegain = (
  | {
      kind: 'slots';
      of: SlotKind;
      all: boolean;
      count: number | null;
      levels: number | null;
      maxLevel: number;
      rolled: number | null;
      price: { resource: string; perLevel: number[] } | null;
      optional: boolean;
    }
  | { kind: 'resource'; resource: string; amount: number | 'all'; onInitiative: boolean }
  | { kind: 'fromSlot'; of: SlotKind; resource: string; perLevel: number[] | null }
) & { afterShortRest: boolean };

export type SlotsRegain = Extract<LineRegain, { kind: 'slots' }>;
export type FromSlotRegain = Extract<LineRegain, { kind: 'fromSlot' }>;

export interface RegainCost {
  resource: string;
  amount: number;
}

// Slots per level for a slot regain (with the rolled level, if any), the level of the slot a conversion expends, or
// nothing back for an optional regain.
export type RegainPick =
  | { kind: 'slots'; slots: Readonly<Partial<Record<number, number>>>; roll: number | null }
  | { kind: 'fromSlot'; level: number }
  | { kind: 'nothing' };

export type RegainBlocker = 'notEnough' | 'nothingToRegain' | 'noSlotLeft' | 'priceShort';

export type RegainRefusal = RegainBlocker | 'nothingPicked' | 'overLevels' | 'tooManySlots' | 'notSpent' | 'tooHigh' | 'invalidAmount';

export interface RegainOption {
  level: number;
  spent: number;
  price: number | null;
}

export interface ConvertOption {
  level: number;
  left: number;
  gain: number;
  // What the resource can take of the gain; the rest is lost.
  fits: number;
}

const LEVELS = Array.from({ length: SPELL_LEVELS }, (_, index) => index + 1);

function resourceOf(character: Character, id: string): Resource | undefined {
  return character.resources.find((resource) => resource.id === id);
}

function resourceLeftOf(character: Character, id: string): number {
  const resource = resourceOf(character, id);
  return resource === undefined ? 0 : resourceLeft(resource);
}

function usedOf(character: Character, id: string): number {
  return resourceOf(character, id)?.used ?? 0;
}

function withResourceUsed(character: Character, id: string, used: (resource: Resource) => number): Character {
  return {
    ...character,
    resources: character.resources.map((resource) => (resource.id === id ? { ...resource, used: used(resource) } : resource)),
  };
}

function isWhole(amount: number, min: number, max: number): boolean {
  return Number.isInteger(amount) && amount >= min && amount <= max;
}

export function needsPick(regain: LineRegain): boolean {
  return regain.kind === 'fromSlot' || (regain.kind === 'slots' && !regain.all);
}

function priceAt(regain: SlotsRegain, level: number): number | null {
  return regain.price === null ? null : (regain.price.perLevel[level - 1] ?? null);
}

// A bought slot refills a spent one, or else is an extra slot past the maximum.
function extraNeeded(character: Character, level: number, count: number): number {
  return Math.max(0, count - slotAt(character.spellSlots, level).used);
}

// The levels a slot regain can give a slot of now, lowest first; none above the highest level or the budget.
export function slotsToRegain(character: Character, regain: SlotsRegain): RegainOption[] {
  if (regain.all) {
    return [];
  }
  const highest = Math.min(regain.maxLevel, regain.levels ?? regain.maxLevel);
  if (regain.of === 'pact') {
    const { level, used } = character.pactSlots;
    return used > 0 && level <= highest ? [{ level, spent: used, price: null }] : [];
  }
  const { price } = regain;
  const left = price === null ? 0 : resourceLeftOf(character, price.resource);
  return LEVELS.filter((level) => level <= highest).flatMap((level): RegainOption[] => {
    const { used } = slotAt(character.spellSlots, level);
    const cost = priceAt(regain, level);
    if (price === null) {
      return used > 0 ? [{ level, spent: used, price: null }] : [];
    }
    const fitsExtra = extraSlotsAt(character.extraSlots, level) + extraNeeded(character, level, 1) <= PLAY_LIMITS.extraSlots.max;
    return cost !== null && cost <= left && fitsExtra ? [{ level, spent: used, price: cost }] : [];
  });
}

export function gainFromSlot(regain: FromSlotRegain, level: number): number {
  return regain.perLevel === null ? level : (regain.perLevel[level - 1] ?? 0);
}

// The slots a conversion can expend now, lowest first.
export function slotsToConvert(character: Character, regain: FromSlotRegain): ConvertOption[] {
  const room = usedOf(character, regain.resource);
  const option = (level: number, left: number): ConvertOption[] => {
    const gain = gainFromSlot(regain, level);
    return left > 0 && gain > 0 ? [{ level, left, gain, fits: Math.min(gain, room) }] : [];
  };
  if (regain.of === 'pact') {
    const { count, level, used } = character.pactSlots;
    return option(level, Math.max(0, count - used));
  }
  return LEVELS.flatMap((level) => option(level, slotsLeftAt(character, level)));
}

function costsShort(character: Character, costs: readonly RegainCost[]): boolean {
  return costs.some(({ resource, amount }) => resourceLeftOf(character, resource) < amount);
}

function nothingSpent(character: Character, of: SlotKind): boolean {
  return of === 'pact' ? character.pactSlots.used === 0 : character.spellSlots.every((slot) => slot.used === 0);
}

// Why the line can't be used now, before anything is picked; null when it can.
export function regainBlocker(character: Character, costs: readonly RegainCost[], regain: LineRegain): RegainBlocker | null {
  if (costsShort(character, costs)) {
    return 'notEnough';
  }
  switch (regain.kind) {
    case 'slots':
      if (regain.all) {
        return nothingSpent(character, regain.of) ? 'nothingToRegain' : null;
      }
      if (regain.optional || slotsToRegain(character, regain).length > 0) {
        return null;
      }
      return regain.price === null ? 'nothingToRegain' : 'priceShort';
    case 'resource':
      return usedOf(character, regain.resource) === 0 ? 'nothingToRegain' : null;
    case 'fromSlot':
      if (slotsToConvert(character, regain).length === 0) {
        return 'noSlotLeft';
      }
      return usedOf(character, regain.resource) === 0 ? 'nothingToRegain' : null;
  }
}

type Picked = { level: number; count: number }[];

function pickedSlots(slots: Readonly<Partial<Record<number, number>>>): Picked | null {
  const picked: Picked = [];
  for (const [key, count = 0] of Object.entries(slots)) {
    const level = Number(key);
    if (!isWhole(level, 1, SPELL_LEVELS) || !isWhole(count, 0, SPELL_LEVELS)) {
      return null;
    }
    if (count > 0) {
      picked.push({ level, count });
    }
  }
  return picked;
}

function slotsRefusal(character: Character, regain: SlotsRegain, picked: Picked, roll: number | null): RegainRefusal | null {
  if (regain.rolled !== null && (roll === null || !isWhole(roll, 1, regain.rolled))) {
    return 'invalidAmount';
  }
  const highest = Math.min(regain.maxLevel, roll ?? regain.maxLevel);
  if (picked.some(({ level }) => level > highest || (regain.price !== null && priceAt(regain, level) === null))) {
    return 'tooHigh';
  }
  if (regain.count !== null && picked.reduce((sum, { count }) => sum + count, 0) > regain.count) {
    return 'tooManySlots';
  }
  if (regain.levels !== null && picked.reduce((sum, { level, count }) => sum + level * count, 0) > regain.levels) {
    return 'overLevels';
  }
  if (regain.of === 'pact') {
    const { level, used } = character.pactSlots;
    return picked.every((slot) => slot.level === level && slot.count <= used) ? null : 'notSpent';
  }
  if (regain.price === null) {
    return picked.every(({ level, count }) => count <= slotAt(character.spellSlots, level).used) ? null : 'notSpent';
  }
  const total = picked.reduce((sum, { level, count }) => sum + (priceAt(regain, level) ?? 0) * count, 0);
  if (total > resourceLeftOf(character, regain.price.resource)) {
    return 'priceShort';
  }
  const tooMany = picked.some(
    ({ level, count }) => extraSlotsAt(character.extraSlots, level) + extraNeeded(character, level, count) > PLAY_LIMITS.extraSlots.max,
  );
  return tooMany ? 'tooManySlots' : null;
}

function withSlotsRegained(character: Character, regain: SlotsRegain, picked: Picked): Character {
  if (regain.of === 'pact') {
    const back = picked.reduce((sum, { count }) => sum + count, 0);
    return { ...character, pactSlots: { ...character.pactSlots, used: character.pactSlots.used - back } };
  }
  const countAt = (level: number) => picked.find((slot) => slot.level === level)?.count ?? 0;
  const { price } = regain;
  const total = picked.reduce((sum, { level, count }) => sum + (priceAt(regain, level) ?? 0) * count, 0);
  const paid = price === null ? character : withResourceUsed(character, price.resource, (resource) => resource.used + total);
  return {
    ...paid,
    spellSlots: paid.spellSlots.map((slot, index) => ({ ...slot, used: Math.max(0, slot.used - countAt(index + 1)) })),
    extraSlots:
      price === null ? paid.extraSlots : paid.extraSlots.map((extra, index) => extra + extraNeeded(paid, index + 1, countAt(index + 1))),
  };
}

function regainSlots(character: Character, regain: SlotsRegain, pick: RegainPick | null): PlayResult<RegainRefusal> {
  if (regain.all) {
    if (nothingSpent(character, regain.of)) {
      return { ok: false, reason: 'nothingToRegain' };
    }
    return regain.of === 'pact'
      ? { ok: true, character: { ...character, pactSlots: { ...character.pactSlots, used: 0 } } }
      : { ok: true, character: { ...character, spellSlots: character.spellSlots.map((slot) => ({ ...slot, used: 0 })) } };
  }
  if (pick?.kind === 'nothing' && regain.optional) {
    return { ok: true, character };
  }
  if (pick?.kind !== 'slots') {
    return { ok: false, reason: 'nothingPicked' };
  }
  const picked = pickedSlots(pick.slots);
  if (picked === null) {
    return { ok: false, reason: 'invalidAmount' };
  }
  if (picked.length === 0) {
    return { ok: false, reason: 'nothingPicked' };
  }
  const refusal = slotsRefusal(character, regain, picked, pick.roll);
  return refusal === null ? { ok: true, character: withSlotsRegained(character, regain, picked) } : { ok: false, reason: refusal };
}

function regainFromSlot(character: Character, regain: FromSlotRegain, pick: RegainPick | null): PlayResult<RegainRefusal> {
  if (pick?.kind !== 'fromSlot') {
    return { ok: false, reason: 'nothingPicked' };
  }
  if (!isWhole(pick.level, 1, SPELL_LEVELS)) {
    return { ok: false, reason: 'invalidAmount' };
  }
  const gain = gainFromSlot(regain, pick.level);
  if (gain === 0) {
    return { ok: false, reason: 'tooHigh' };
  }
  if (regain.of === 'pact' && pick.level !== character.pactSlots.level) {
    return { ok: false, reason: 'noSlotLeft' };
  }
  const expended = expendSlot(character, regain.of === 'pact' ? 'pact' : pick.level);
  if (!expended.ok) {
    return expended;
  }
  if (usedOf(character, regain.resource) === 0) {
    return { ok: false, reason: 'nothingToRegain' };
  }
  return { ok: true, character: withResourceUsed(expended.character, regain.resource, (resource) => Math.max(0, resource.used - gain)) };
}

function regainResource(character: Character, regain: Extract<LineRegain, { kind: 'resource' }>): PlayResult<RegainRefusal> {
  const { amount } = regain;
  if (usedOf(character, regain.resource) === 0) {
    return { ok: false, reason: 'nothingToRegain' };
  }
  return {
    ok: true,
    character: withResourceUsed(character, regain.resource, (resource) => (amount === 'all' ? 0 : Math.max(0, resource.used - amount))),
  };
}

// Pays the costs, then gives back what the regain gives for the pick, all or nothing. A bought slot costs its price.
export function applyRegain(
  character: Character,
  costs: readonly RegainCost[],
  regain: LineRegain,
  pick: RegainPick | null,
): PlayResult<RegainRefusal> {
  if (costsShort(character, costs)) {
    return { ok: false, reason: 'notEnough' };
  }
  const paid = spendCosts(character, costs.map(({ resource, amount }) => ({ id: resource, amount })));
  if (!paid.ok) {
    return paid;
  }
  switch (regain.kind) {
    case 'slots':
      return regainSlots(paid.character, regain, pick);
    case 'resource':
      return regainResource(paid.character, regain);
    case 'fromSlot':
      return regainFromSlot(paid.character, regain, pick);
  }
}
