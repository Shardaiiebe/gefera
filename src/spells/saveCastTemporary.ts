import type { TFunction } from 'i18next';
import type { SaveChange } from '@/characters/sheetTypes';
import type { Character } from '@/domain/character';
import { playStateOf, type Spell } from '@/domain/play';
import { withTemporary } from '@/rules/spellcasting';
import { temporaryGainText } from './spellView';

// The temporary hit points rolled after a cast, joined to the cast's Undo. Returns the line saying what it applied.
export function saveCastTemporary(character: Character, spell: Spell, total: number, save: SaveChange, t: TFunction): string {
  const gained = withTemporary(character, total);
  return save({ field: 'play', value: playStateOf(gained.character) }, { kind: 'cast', name: spell.name }, { joinUndo: true })
    ? temporaryGainText(gained.gain, t)
    : t('spells.temporaryNotSaved');
}
