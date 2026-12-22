import { SWAP_CANTRIPS, type Effect, type SwapAt } from '@/domain/effects';
import { slugOfId } from '@/domain/library';
import { choiceKey, choiceKeyParts } from './deriveSources';

// A held pick a level-up may replace: one of a choice's picks, or a cantrip a class knows.
export type SwapTarget = { kind: 'choice'; key: string } | { kind: 'cantrips'; classId: string };

// Swap effects of one holder with the same group id allow one replacement among them per level-up.
export interface SwapGroup {
  holder: string;
  name: string;
  id: string;
}

export interface SwapRule {
  target: SwapTarget;
  at: SwapAt;
  // The class whose levels count; null for a choice outside a class (a feat's), where any class's level counts.
  classId: string | null;
  group: SwapGroup | null;
}

export interface SwapInput {
  effect: Effect;
  entryId: string;
  entryName: string;
  classId: string | null;
  take: number;
}

export function sameGroup(a: SwapGroup | null, b: SwapGroup | null): boolean {
  return a !== null && b !== null && a.holder === b.holder && a.id === b.id;
}

// "<slug>#<choose id>" of a choice key, as a swap effect names it.
function slugChoice(key: string): string {
  const { entryId, chooseId } = choiceKeyParts(key);
  return `${slugOfId(entryId)}#${chooseId}`;
}

// The swaps the active effects allow: a choice with `swap`, and swap effects, which name a choice by its entry's slug
// so they reach it in whichever pack holds it.
export function swapRules(active: readonly SwapInput[], choiceKeys: readonly string[]): SwapRule[] {
  return active.flatMap(({ effect, entryId, entryName, classId, take }): SwapRule[] => {
    if (effect.kind === 'choose') {
      return effect.swap === undefined ? [] : [{ target: { kind: 'choice', key: choiceKey(entryId, effect.id, take) }, at: effect.swap, classId, group: null }];
    }
    if (effect.kind !== 'swap') {
      return [];
    }
    const group = effect.group === undefined ? null : { holder: entryId, name: entryName, id: effect.group };
    if (effect.of === SWAP_CANTRIPS) {
      return classId === null ? [] : [{ target: { kind: 'cantrips', classId }, at: effect.at, classId, group }];
    }
    return choiceKeys.filter((key) => slugChoice(key) === effect.of).map((key) => ({ target: { kind: 'choice', key }, at: effect.at, classId, group }));
  });
}

export interface SwapLevel {
  // The class the level is taken in, and its new level.
  classId: string;
  classLevel: number;
  asiLevels: readonly number[];
  // Whether the target takes more picks at this level.
  gained: boolean;
}

export function swapApplies(rule: SwapRule, level: SwapLevel): boolean {
  if (rule.classId !== null && rule.classId !== level.classId) {
    return false;
  }
  switch (rule.at) {
    case 'eachLevel':
      return true;
    case 'asiLevels':
      return level.asiLevels.includes(level.classLevel);
    case 'newPicks':
      return level.gained;
    // Changed on the sheet instead, so the level-up adds no step for it.
    case 'anyTime':
      return false;
  }
}

// The keys of the choices whose picks can be changed at any time (Tasha's p. 16, the Armorer's model,
// which changes on any rest).
export function anyTimeChoices(rules: readonly SwapRule[]): Set<string> {
  return new Set(rules.flatMap((rule) => (rule.at === 'anyTime' && rule.target.kind === 'choice' ? [rule.target.key] : [])));
}

export interface PickSwap {
  out: string | null;
  in: string | null;
}

// The picks with `out` replaced by `in`, when `out` is held and `in` isn't.
export function swappedPicks(picks: readonly string[], swap: PickSwap | undefined): string[] {
  const { out, in: into } = swap ?? { out: null, in: null };
  if (out === null || into === null || !picks.includes(out) || picks.includes(into)) {
    return [...picks];
  }
  return picks.map((pick) => (pick === out ? into : pick));
}

// The picks before a swap: `in` back to `out`, when `in` is held and `out` isn't.
export function unswappedPicks(picks: readonly string[], swap: PickSwap | undefined): string[] {
  return swap === undefined ? [...picks] : swappedPicks(picks, { out: swap.in, in: swap.out });
}

export interface StepPicks {
  picks: string[];
  swap: PickSwap | undefined;
}

// A choice step's picks, which show the swap, as picks before the swap, and what is left of the swap: dropping the
// swapped-in option keeps the replaced pick and only the swap's `out`, and picking the replaced one again ends it.
export function unswappedStepPicks(picks: readonly string[], swap: PickSwap | undefined): StepPicks {
  if (swap === undefined || swap.out === null || swap.in === null) {
    return { picks: [...picks], swap };
  }
  if (picks.includes(swap.out)) {
    return { picks: [...picks], swap: undefined };
  }
  if (picks.includes(swap.in)) {
    return { picks: unswappedPicks(picks, swap), swap };
  }
  return { picks: [...picks, swap.out], swap: { out: swap.out, in: null } };
}
