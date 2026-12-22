import type { TFunction } from 'i18next';
import { listed } from '@/characters/automationText';
import type { PlayAction } from '@/characters/undo';
import type { Character, CharacterChange } from '@/domain/character';
import { playStateOf } from '@/domain/play';
import type { ActionLine } from '@/rules/derive';
import { applyInitiativeMoments, initiativeMoments, type AppliedMoment } from '@/rules/rollMoments';

export interface InitiativeChange {
  change: Extract<CharacterChange, { field: 'play' }>;
  action: PlayAction;
  applied: AppliedMoment[];
}

// What an initiative roll from the sheet gives back, as one play change named after its lines. Null when nothing does.
export function initiativeChange(character: Character, actions: readonly ActionLine[], t: TFunction): InitiativeChange | null {
  const { character: after, applied } = applyInitiativeMoments(character, initiativeMoments(actions));
  if (applied.length === 0) {
    return null;
  }
  return {
    change: { field: 'play', value: playStateOf(after) },
    action: { kind: 'resource', name: listed(applied.map(({ name }) => name), t) },
    applied,
  };
}

export function momentLines(applied: readonly AppliedMoment[], t: TFunction): string[] {
  return applied.map(({ name, resource, amount }) => t('rolls.moment', { name, resource, amount }));
}
