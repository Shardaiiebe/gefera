import type { Condition } from '@/rules/conditions';
import type { Character, HitPoints, Range } from './character';
import type { LibraryRef } from './pack';

export const HIT_DICE = ['d6', 'd8', 'd10', 'd12'] as const;

export type HitDie = (typeof HIT_DICE)[number];

export const SPELL_LEVELS = 9;

export interface SlotCount {
  max: number;
  used: number;
}

export interface PactSlots {
  count: number;
  level: number;
  used: number;
}

// `source` names what grants a spell or resource (a choice key, an effect key or `item:<id>`); null = added by hand.
// `countsFor` is the class (entry id) a prepared spell on several classes' lists counts for; null = the rules pick.
export interface Spell {
  id: string;
  name: string;
  level: number;
  prepared: boolean;
  alwaysPrepared: boolean;
  concentration: boolean;
  ritual: boolean;
  notes: string;
  libraryRef: LibraryRef | null;
  source: string | null;
  countsFor: string | null;
}

export type SpellV3 = Omit<Spell, 'countsFor'>;

export type SpellV2 = Omit<SpellV3, 'source'>;

export type SpellV1 = Omit<SpellV2, 'libraryRef'>;

export function upgradeSpellV1(spell: SpellV1 & Partial<Pick<SpellV2, 'libraryRef'>>): SpellV2 {
  return { ...spell, libraryRef: spell.libraryRef ?? null };
}

export function upgradeSpellV3(spell: SpellV3 & Partial<Pick<Spell, 'countsFor'>>): Spell {
  return { ...spell, countsFor: spell.countsFor ?? null };
}

export function withSource<T extends object>(record: T & Partial<{ source: string | null }>): T & { source: string | null } {
  return { ...record, source: record.source ?? null };
}

export type RecoverAmount = { kind: 'all' } | { kind: 'fixed'; amount: number } | { kind: 'entered' };

export type Recovery =
  | { on: 'shortRest' | 'dawn'; amount: RecoverAmount }
  | { on: 'longRest'; amount: RecoverAmount; onShortRest: number | null }
  | { on: 'manual' };

export interface Resource {
  id: string;
  name: string;
  max: number;
  used: number;
  pool: boolean;
  recovery: Recovery;
  source: string | null;
}

export type ResourceV1 = Omit<Resource, 'source'>;

export interface DeathSaves {
  successes: number;
  failures: number;
}

// `states` are the keys of the states the character is in (`${entryId}#${stateId}`, from the rules); a rest ends them.
export interface PlayFields {
  spells: Spell[];
  spellSlots: SlotCount[];
  // Per level, unspent slots past the maximum (a slot Font of Magic creates); a long rest takes them away.
  extraSlots: number[];
  pactSlots: PactSlots;
  resources: Resource[];
  hitDice: Record<HitDie, SlotCount>;
  deathSaves: DeathSaves;
  conditions: Condition[];
  exhaustion: number;
  concentration: string | null;
  states: string[];
  // Per state key, the option picked when the state started.
  statePicks: Record<string, string>;
  // Wild Shape's pool while in a form, its maximum from the creature. Temporary hit points stay the character's.
  formHitPoints: FormHitPoints | null;
  // The creatures of the forms started last, by slug, most recent first.
  recentForms: string[];
}

export type FormHitPoints = Pick<HitPoints, 'current'>;

export type PlayFieldsV6 = Omit<PlayFields, 'states' | 'statePicks' | 'extraSlots' | 'formHitPoints' | 'recentForms'>;

export const PLAY_LIMITS = {
  spellsMax: 300,
  spellNameMaxLength: 100,
  spellNotesMaxLength: 500,
  spellLevel: { min: 0, max: SPELL_LEVELS },
  slotMax: { min: 0, max: 9 },
  extraSlots: { min: 0, max: 9 },
  pactCount: { min: 0, max: 9 },
  pactLevel: { min: 1, max: 5 },
  resourcesMax: 50,
  resourceNameMaxLength: 100,
  resourceMax: { min: 1, max: 999 },
  recoverAmount: { min: 1, max: 999 },
  hitDiceMax: { min: 0, max: 20 },
  hitDiceTotalMax: 20,
  deathSaves: { min: 0, max: 3 },
  concentrationMaxLength: 100,
  statesMax: 20,
  recentFormsMax: 10,
} as const satisfies {
  spellsMax: number;
  spellNameMaxLength: number;
  spellNotesMaxLength: number;
  spellLevel: Range;
  slotMax: Range;
  extraSlots: Range;
  pactCount: Range;
  pactLevel: Range;
  resourcesMax: number;
  resourceNameMaxLength: number;
  resourceMax: Range;
  recoverAmount: Range;
  hitDiceMax: Range;
  hitDiceTotalMax: number;
  deathSaves: Range;
  concentrationMaxLength: number;
  statesMax: number;
  recentFormsMax: number;
};

export type PlayResult<Reason extends string> = { ok: true; character: Character } | { ok: false; reason: Reason };

export type RestEvent = 'shortRest' | 'longRest' | 'dawn';

export type EnteredAmounts = Readonly<Record<string, number>>;

export function noDeathSaves(): DeathSaves {
  return { successes: 0, failures: 0 };
}

export function emptyPlayFields(): PlayFields {
  return {
    spells: [],
    spellSlots: Array.from({ length: SPELL_LEVELS }, () => ({ max: 0, used: 0 })),
    extraSlots: noExtraSlots(),
    pactSlots: { count: 0, level: 1, used: 0 },
    resources: [],
    hitDice: { d6: { max: 0, used: 0 }, d8: { max: 0, used: 0 }, d10: { max: 0, used: 0 }, d12: { max: 0, used: 0 } },
    deathSaves: noDeathSaves(),
    conditions: [],
    exhaustion: 0,
    concentration: null,
    states: [],
    statePicks: {},
    formHitPoints: null,
    recentForms: [],
  };
}

export function noExtraSlots(): number[] {
  return Array.from({ length: SPELL_LEVELS }, () => 0);
}

export function slotAt(slots: readonly SlotCount[], level: number): SlotCount {
  return slots[level - 1] ?? { max: 0, used: 0 };
}

export function extraSlotsAt(extraSlots: readonly number[], level: number): number {
  return extraSlots[level - 1] ?? 0;
}

// Spell slots of a level that can still be spent, extra slots included.
export function slotsLeftAt(character: Pick<PlayFields, 'spellSlots' | 'extraSlots'>, level: number): number {
  const { max, used } = slotAt(character.spellSlots, level);
  return Math.max(0, max - used) + extraSlotsAt(character.extraSlots, level);
}

export function totalHitDice(hitDice: Readonly<Record<HitDie, SlotCount>>): number {
  return HIT_DICE.reduce((sum, die) => sum + hitDice[die].max, 0);
}

export function clampUsed<T extends { used: number }>(count: T, max: number): T {
  return { ...count, used: Math.min(max, Math.max(0, count.used)) };
}

// Death saves only count at 0 HP: any hit points clear them.
export function settledDeathSaves(hitPoints: Pick<HitPoints, 'current'>, saves: DeathSaves): DeathSaves {
  return hitPoints.current > 0 && (saves.successes > 0 || saves.failures > 0) ? noDeathSaves() : saves;
}

export interface PlayState {
  hitPoints: { current: number; temporary: number };
  slotsUsed: number[];
  extraSlots: number[];
  pactSlotsUsed: number;
  resourcesUsed: Record<string, number>;
  hitDiceUsed: Record<HitDie, number>;
  deathSaves: DeathSaves;
  conditions: Condition[];
  exhaustion: number;
  concentration: string | null;
  states: string[];
  statePicks: Record<string, string>;
  formHitPoints: FormHitPoints | null;
  recentForms: string[];
}

export function playStateOf(character: Character): PlayState {
  return {
    hitPoints: { current: character.hitPoints.current, temporary: character.hitPoints.temporary },
    slotsUsed: character.spellSlots.map((slot) => slot.used),
    extraSlots: [...character.extraSlots],
    pactSlotsUsed: character.pactSlots.used,
    resourcesUsed: Object.fromEntries(character.resources.map((resource) => [resource.id, resource.used])),
    hitDiceUsed: {
      d6: character.hitDice.d6.used,
      d8: character.hitDice.d8.used,
      d10: character.hitDice.d10.used,
      d12: character.hitDice.d12.used,
    },
    deathSaves: { ...character.deathSaves },
    conditions: [...character.conditions],
    exhaustion: character.exhaustion,
    concentration: character.concentration,
    states: [...character.states],
    statePicks: { ...character.statePicks },
    formHitPoints: character.formHitPoints === null ? null : { ...character.formHitPoints },
    recentForms: [...character.recentForms],
  };
}

function hitDiceWithUsed(
  hitDice: Readonly<Record<HitDie, SlotCount>>,
  used: Readonly<Record<HitDie, number>>,
): Record<HitDie, SlotCount> {
  const withUsed = (die: HitDie) => clampUsed({ ...hitDice[die], used: used[die] }, hitDice[die].max);
  return { d6: withUsed('d6'), d8: withUsed('d8'), d10: withUsed('d10'), d12: withUsed('d12') };
}

// Resources the state doesn't know keep their own use; state entries for removed resources are ignored.
export function withPlayState(character: Character, state: PlayState): Character {
  const hitPoints = { ...character.hitPoints, ...state.hitPoints };
  return {
    ...character,
    hitPoints,
    spellSlots: character.spellSlots.map((slot, index) =>
      clampUsed({ ...slot, used: state.slotsUsed[index] ?? slot.used }, slot.max),
    ),
    extraSlots: character.extraSlots.map((extra, index) =>
      Math.min(PLAY_LIMITS.extraSlots.max, Math.max(0, state.extraSlots[index] ?? extra)),
    ),
    pactSlots: clampUsed({ ...character.pactSlots, used: state.pactSlotsUsed }, character.pactSlots.count),
    resources: character.resources.map((resource) =>
      clampUsed({ ...resource, used: state.resourcesUsed[resource.id] ?? resource.used }, resource.max),
    ),
    hitDice: hitDiceWithUsed(character.hitDice, state.hitDiceUsed),
    deathSaves: settledDeathSaves(hitPoints, { ...state.deathSaves }),
    conditions: [...new Set(state.conditions)],
    exhaustion: state.exhaustion,
    concentration: state.concentration,
    states: [...new Set(state.states)],
    statePicks: { ...state.statePicks },
    formHitPoints: state.formHitPoints === null ? null : { ...state.formHitPoints },
    recentForms: [...state.recentForms],
  };
}
