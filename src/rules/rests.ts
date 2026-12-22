import type { Character } from '@/domain/character';
import {
  HIT_DICE,
  noDeathSaves,
  noExtraSlots,
  settledDeathSaves,
  totalHitDice,
  type EnteredAmounts,
  type HitDie,
  type PlayResult,
  type SlotCount,
} from '@/domain/play';
import { applyHealing } from './hitPoints';
import { recoverResources } from './resources';

export interface ShortRestInput {
  hitDiceSpent: Readonly<Record<HitDie, number>>;
  hitPointsRegained: number;
  entered: EnteredAmounts;
}

const LARGEST_DIE_FIRST: readonly HitDie[] = HIT_DICE.toReversed();

function mapHitDice(
  hitDice: Readonly<Record<HitDie, SlotCount>>,
  change: (count: SlotCount, die: HitDie) => SlotCount,
): Record<HitDie, SlotCount> {
  return {
    d6: change(hitDice.d6, 'd6'),
    d8: change(hitDice.d8, 'd8'),
    d10: change(hitDice.d10, 'd10'),
    d12: change(hitDice.d12, 'd12'),
  };
}

// SRD 5.1 page 87: spend hit dice for HP (the player enters the total rolled, Constitution included).
export function shortRest(
  character: Character,
  input: ShortRestInput,
): PlayResult<'notEnoughHitDice' | 'invalidAmount'> {
  const { hitDice } = character;
  if (HIT_DICE.some((die) => !Number.isInteger(input.hitDiceSpent[die]) || input.hitDiceSpent[die] < 0)) {
    return { ok: false, reason: 'invalidAmount' };
  }
  if (HIT_DICE.some((die) => hitDice[die].used + input.hitDiceSpent[die] > hitDice[die].max)) {
    return { ok: false, reason: 'notEnoughHitDice' };
  }
  const hitPoints = applyHealing(character.hitPoints, input.hitPointsRegained);
  return {
    ok: true,
    character: {
      ...character,
      hitPoints,
      hitDice: mapHitDice(hitDice, (count, die) => ({ ...count, used: count.used + input.hitDiceSpent[die] })),
      pactSlots: { ...character.pactSlots, used: 0 },
      resources: recoverResources(character.resources, 'shortRest', input.entered),
      deathSaves: settledDeathSaves(hitPoints, character.deathSaves),
      states: [],
      statePicks: {},
      formHitPoints: null,
    },
  };
}

// SRD 5.1 page 87: at least half the total hit dice back (minimum one), and only with at least 1 HP.
export function hitDiceAfterLongRest(hitDice: Readonly<Record<HitDie, SlotCount>>): Record<HitDie, SlotCount> {
  const total = totalHitDice(hitDice);
  let budget = total === 0 ? 0 : Math.max(1, Math.floor(total / 2));
  const regained: Partial<Record<HitDie, number>> = {};
  for (const die of LARGEST_DIE_FIRST) {
    const back = Math.min(hitDice[die].used, budget);
    regained[die] = back;
    budget -= back;
  }
  return mapHitDice(hitDice, (count, die) => ({ ...count, used: count.used - (regained[die] ?? 0) }));
}

export function longRest(character: Character, entered: EnteredAmounts): PlayResult<'noHitPoints'> {
  const { hitPoints } = character;
  if (hitPoints.current === 0) {
    return { ok: false, reason: 'noHitPoints' };
  }
  return {
    ok: true,
    character: {
      ...character,
      hitPoints: { ...hitPoints, current: Math.max(hitPoints.current, hitPoints.max), temporary: 0 },
      hitDice: hitDiceAfterLongRest(character.hitDice),
      spellSlots: character.spellSlots.map((slot) => ({ ...slot, used: 0 })),
      extraSlots: noExtraSlots(),
      pactSlots: { ...character.pactSlots, used: 0 },
      resources: recoverResources(character.resources, 'longRest', entered),
      deathSaves: noDeathSaves(),
      exhaustion: Math.max(0, character.exhaustion - 1),
      states: [],
      statePicks: {},
      formHitPoints: null,
    },
  };
}

// Every state (a rage, a Bladesong) is long over by the time any rest ends.
export function dawn(character: Character, entered: EnteredAmounts): Character {
  return { ...character, resources: recoverResources(character.resources, 'dawn', entered), states: [], statePicks: {}, formHitPoints: null };
}
