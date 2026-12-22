import type { CharacterChange } from './character';

export type SheetMode = 'locked' | 'editing' | 'archived';

export function sheetMode(archived: boolean, editing: boolean): SheetMode {
  if (archived) {
    return 'archived';
  }
  return editing ? 'editing' : 'locked';
}

export function canChangePlayValues(mode: SheetMode): boolean {
  return mode !== 'archived';
}

export function isChangeAllowed(change: CharacterChange, mode: SheetMode): boolean {
  switch (mode) {
    case 'editing':
      return true;
    case 'archived':
      return false;
    case 'locked':
      return isPlayChange(change) || isLevelUp(change);
  }
}

// The level-up dialog is a deliberate step of its own, so it and its undo work on a locked sheet.
function isLevelUp(change: CharacterChange): boolean {
  return change.field === 'levelUp' || change.field === 'undoLevelUp';
}

function isPlayChange(change: CharacterChange): boolean {
  switch (change.field) {
    case 'hitPoints':
      return change.part !== 'max';
    case 'coins':
    case 'play':
    case 'spellPrepared':
    case 'prepareListSpell':
    case 'xp':
    case 'spellSets':
    case 'prepareSet':
      return true;
    case 'spells':
    case 'spellSlotMax':
    case 'pactSlots':
    case 'resources':
    case 'hitDiceMax':
      return false;
    case 'name':
    case 'race':
    case 'classes':
    case 'abilityScore':
    case 'saveProficiency':
    case 'skill':
    case 'armorClass':
    case 'speed':
    case 'tools':
    case 'proficiencyList':
    case 'attunementLimit':
    case 'build':
    case 'override':
    case 'details':
    case 'manualToggle':
    case 'levelUp':
    case 'undoLevelUp':
      return false;
  }
}

// While content the build names is missing, only play, the name, the details and the switch to manual go through.
export function isAllowedWithoutContent(change: CharacterChange): boolean {
  return isPlayChange(change) || change.field === 'name' || change.field === 'details' || change.field === 'manualToggle';
}
