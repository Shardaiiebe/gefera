import { describe, expect, it } from 'vitest';
import type { PlayAction } from '@/characters/undo';
import type { SaveChange, SaveOptions } from '@/characters/sheetTypes';
import { newCharacter, type Character, type CharacterChange } from '@/domain/character';
import { playStateOf, type Spell } from '@/domain/play';
import { i18n } from '@/i18n/i18n';
import { testName } from '@/rules/testLibrary';
import { saveCastTemporary } from './saveCastTemporary';

const t = i18n.t;

const caster = (temporary: number): Character => {
  const character = newCharacter({ id: 'hero', campaignId: 'k1', name: testName('Hero'), now: 1 });
  return { ...character, hitPoints: { ...character.hitPoints, temporary } };
};

const falseLife: Spell = {
  id: 'false-life',
  name: 'False Life',
  level: 1,
  prepared: true,
  alwaysPrepared: false,
  concentration: false,
  ritual: false,
  notes: '',
  libraryRef: null,
  source: null,
  countsFor: null,
};

function recorder(saved: boolean) {
  const calls: { change: CharacterChange; action: PlayAction | undefined; options: SaveOptions | undefined }[] = [];
  const save: SaveChange = (change: CharacterChange, action?: PlayAction, options?: SaveOptions) => {
    calls.push({ change, action, options });
    return saved;
  };
  return { calls, save };
}

describe('saveCastTemporary', () => {
  it('saves the higher amount as part of the cast, so one Undo takes back both', () => {
    const { calls, save } = recorder(true);

    expect(saveCastTemporary(caster(2), falseLife, 7, save, t)).toBe('Gained 7 temporary hit points.');
    expect(calls).toEqual([
      { change: { field: 'play', value: playStateOf(caster(7)) }, action: { kind: 'cast', name: 'False Life' }, options: { joinUndo: true } },
    ]);
  });

  it('keeps what the caster has when it is higher', () => {
    const { calls, save } = recorder(true);

    expect(saveCastTemporary(caster(9), falseLife, 6, save, t)).toBe('Kept 9 temporary hit points. The spell gave 6.');
    expect(calls[0]?.change).toEqual({ field: 'play', value: playStateOf(caster(9)) });
  });

  it('says so when the sheet refuses the change', () => {
    expect(saveCastTemporary(caster(0), falseLife, 5, recorder(false).save, t)).toBe("The temporary hit points weren't saved.");
  });
});
