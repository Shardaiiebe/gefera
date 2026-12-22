import type { Character } from '@/domain/character';
import type { StateEnd } from '@/domain/effects';
import { PLAY_LIMITS, type PlayResult } from '@/domain/play';
import { INCAPACITATING } from './conditions';
import type { DerivedState } from './derive';
import { spendCosts } from './resources';

// The first of a state's ends that holds now. `incapacitated` is any incapacitating condition (SRD 5.1 p. 358).
export function heldEnd(
  endsOn: readonly StateEnd[],
  { conditions, hitPoints }: Pick<Character, 'conditions' | 'hitPoints'>,
): StateEnd | null {
  const holds = (end: StateEnd): boolean => {
    switch (end) {
      case 'incapacitated':
        return conditions.some((condition) => INCAPACITATING.includes(condition));
      case 'unconscious':
        return conditions.includes('unconscious');
      case 'zeroHitPoints':
        return hitPoints.current === 0;
    }
  };
  return endsOn.find(holds) ?? null;
}

// One use of a line that starts a state: its costs are spent and the state begins with its pick, or nothing changes.
export function startState(
  character: Character,
  state: string,
  costs: readonly { id: string; amount: number }[],
  pick: string | null = null,
): PlayResult<'notEnough' | 'invalidAmount' | 'tooMany'> {
  const spent = spendCosts(character, costs);
  if (!spent.ok) {
    return spent;
  }
  const states = [...new Set([...character.states, state])];
  if (states.length > PLAY_LIMITS.statesMax) {
    return { ok: false, reason: 'tooMany' };
  }
  const statePicks = pick === null ? character.statePicks : { ...character.statePicks, [state]: pick };
  return { ok: true, character: { ...spent.character, states, statePicks } };
}

export function changeStatePick(character: Character, state: string, pick: string): Character {
  return { ...character, statePicks: { ...character.statePicks, [state]: pick } };
}

// The states and every state within them, however deep.
export function endedWith(states: Iterable<string>, declared: readonly Pick<DerivedState, 'id' | 'within'>[]): Set<string> {
  const ended = new Set(states);
  let grew = true;
  while (grew) {
    grew = false;
    for (const { id, within } of declared) {
      if (within !== null && ended.has(within) && !ended.has(id)) {
        ended.add(id);
        grew = true;
      }
    }
  }
  return ended;
}

export function endState(character: Character, state: string, declared: readonly Pick<DerivedState, 'id' | 'within'>[]): Character {
  const ended = endedWith([state], declared);
  return {
    ...character,
    states: character.states.filter((held) => !ended.has(held)),
    statePicks: Object.fromEntries(Object.entries(character.statePicks).filter(([key]) => !ended.has(key))),
  };
}
