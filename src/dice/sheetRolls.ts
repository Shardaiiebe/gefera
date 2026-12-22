import { createContext, useContext } from 'react';
import type { Campaign } from '@/domain/campaign';
import type { Ability } from '@/rules/abilities';
import type { DerivedAdvantage } from '@/rules/advantages';
import type { AppliedMoment } from '@/rules/rollMoments';
import { toolCheck, type D20Roll, type ToolRoll } from '@/rules/rollPlans';

// A rollable number of the sheet. `line` names the parts of a check's bonus; a tool check can switch its ability.
export type SheetRoll =
  | { kind: 'd20'; roll: Exclude<D20Roll, { kind: 'tool' }>; bonus: number; line: string | null }
  | {
      kind: 'tool';
      tool: ToolRoll;
      ability: Ability | null;
      abilityScores: Readonly<Record<Ability, number>>;
      proficiencyBonus: number;
    };

export interface ShownRoll {
  roll: D20Roll;
  bonus: number;
  line: string | null;
}

// The roll as the dialog shows it, a tool check with the ability picked there.
export function shownRoll(request: SheetRoll, ability: Ability | null): ShownRoll {
  return request.kind === 'd20'
    ? request
    : { ...toolCheck(request.tool, ability, request.abilityScores, request.proficiencyBonus), line: null };
}

export interface SheetRolls {
  advantages: readonly DerivedAdvantage[];
  // Saves what an initiative roll gives back and returns it.
  onInitiative: () => readonly AppliedMoment[];
  // The character's campaign, which keeps whether darts roll one each.
  campaign: Campaign;
  // The companion's or ally's name its rolls carry, null for the character's own.
  by: string | null;
}

// Rolls come only from a locked sheet that isn't archived, and from a companion or an ally page that can change;
// everywhere else the numbers stay text.
export const SheetRollsContext = createContext<SheetRolls | null>(null);

const NO_ADVANTAGES: readonly DerivedAdvantage[] = [];
const NO_MOMENTS = (): readonly AppliedMoment[] => [];

// A companion's or an ally's rolls: the owner's markers aren't theirs, and initiative changes nothing.
export function creatureRolls(campaign: Campaign, by: string): SheetRolls {
  return { advantages: NO_ADVANTAGES, onInitiative: NO_MOMENTS, campaign, by };
}

export function useSheetRolls(): SheetRolls | null {
  return useContext(SheetRollsContext);
}
