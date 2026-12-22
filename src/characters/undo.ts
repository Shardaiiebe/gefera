import type { TFunction } from 'i18next';
import type { ChangeContext } from '@/domain/applyChange';
import type { Character, CharacterChange } from '@/domain/character';
import type { Companion } from '@/domain/companion';
import { switchedItem, type Item, type ItemSwitch } from '@/domain/inventory';
import { playStateOf, type RestEvent } from '@/domain/play';
import { stateCompanionsOf, type CompanionUndoPart } from '@/rules/bringUp';
import type { SlotRef } from '@/rules/spellcasting';

export type PlayAction =
  | { kind: 'cast' | 'resource' | 'endConcentration' | 'endState' | 'statePick'; name: string }
  | { kind: 'slot'; slot: SlotRef }
  | { kind: RestEvent | 'damage' | 'heal' | 'deathSave' | 'conditions' | 'xp' };

export interface GearAction {
  kind: 'equip' | 'unequip' | 'attune' | 'unattune';
  name: string;
}

// The change that brings back what the action changed.
export interface PlayUndo {
  before: CharacterChange;
  action: PlayAction;
}

// The item's switch goes back first, so the play state from before holds again, with any state the gear ended.
export interface GearUndo {
  before: Extract<CharacterChange, { field: 'play' }>;
  action: GearAction;
  item: ItemSwitch;
}

// A cast or a line that brought a companion up takes it back too.
export interface BringUpUndo extends PlayUndo {
  companion: CompanionUndoPart;
}

export type Undo = PlayUndo | GearUndo | BringUpUndo;

// The sheet's Undo also keeps the state companions out before the action, so those its save deleted with their state
// come back as they were.
interface KeptCompanions {
  stateCompanions: readonly Companion[];
}

export type SheetUndo = Undo & KeptCompanions;

export function withStateCompanions<U extends Undo>(undo: U | null, companions: readonly Companion[]): (U & KeptCompanions) | null {
  return undo === null ? null : { ...undo, stateCompanions: stateCompanionsOf(companions) };
}

export function undoAfter(current: Character, change: CharacterChange, action: PlayAction | undefined): PlayUndo | null {
  if (change.field === 'xp') {
    return { before: { field: 'xp', value: current.xp }, action: { kind: 'xp' } };
  }
  return change.field === 'play' && action !== undefined
    ? { before: { field: 'play', value: playStateOf(current) }, action }
    : null;
}

function sameAction(last: PlayAction | GearAction, next: PlayAction): boolean {
  if ('name' in last) {
    return 'name' in next && last.kind === next.kind && last.name === next.name;
  }
  if ('slot' in last) {
    return 'slot' in next && last.slot === next.slot;
  }
  return last.kind === next.kind;
}

// A change that finishes the last one, as the healing a Use rolls, is undone with it: the last undo stays and brings
// back the state from before both. Only a plain play undo for the same action is joined.
export function joinedUndo<L extends Undo, N extends PlayUndo>(last: L | null, next: N | null): L | N | null {
  if (last === null || next === null || 'item' in last || 'companion' in last || !sameAction(last.action, next.action)) {
    return next;
  }
  return last;
}

// Taken before the switch is written, while the character still holds what the gear may end.
export function gearUndo(current: Character, item: Item, flag: ItemSwitch['flag']): GearUndo {
  const on = item[flag];
  const kind = flag === 'equipped' ? (on ? 'unequip' : 'equip') : on ? 'unattune' : 'attune';
  return {
    before: { field: 'play', value: playStateOf(current) },
    action: { kind, name: item.name },
    item: { itemId: item.id, flag, value: on },
  };
}

// A switch whose write lands after the bar changed offers nothing: its snapshot would bring back what came between.
export function offeredGearUndo(undo: GearUndo, tappedAt: number, now: number): GearUndo | null {
  return tappedAt === now ? undo : null;
}

export function undoChange(undo: Undo): CharacterChange {
  return undo.before;
}

export function gearUndoContext(undo: GearUndo, context: ChangeContext | undefined): ChangeContext | undefined {
  return context === undefined
    ? undefined
    : { ...context, items: context.items.map((item) => (item.id === undo.item.itemId ? switchedItem(item, undo.item) : item)) };
}

export function undoLabel(action: PlayAction | GearAction, t: TFunction): string {
  switch (action.kind) {
    case 'cast':
    case 'resource':
    case 'endConcentration':
    case 'endState':
    case 'statePick':
    case 'equip':
    case 'unequip':
    case 'attune':
    case 'unattune':
      return t(`undo.${action.kind}`, { name: action.name });
    case 'slot':
      return action.slot === 'pact' ? t('undo.pactSlot') : t('undo.slot', { level: action.slot });
    case 'shortRest':
    case 'longRest':
    case 'dawn':
    case 'damage':
    case 'heal':
    case 'deathSave':
    case 'conditions':
    case 'xp':
      return t(`undo.${action.kind}`);
  }
}
