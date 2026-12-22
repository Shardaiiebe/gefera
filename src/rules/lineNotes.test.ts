import { describe, expect, it } from 'vitest';
import type { ActionType } from '@/domain/effects';
import { lineNotes, sheetLineNotes } from './lineNotes';

const line = (name: string, type: ActionType = 'action') => ({ type, name });
const note = (label: string, named?: string) => ({ line: named, note: label });

describe('lineNotes', () => {
  const cloak = [line('Draw the hood'), line('Hide', 'bonus'), line('Turn the weave', 'bonus'), line('Borrowed eyes')];
  const named = ['Draw the hood', 'Hide', 'Turn the weave', 'Borrowed eyes'];

  it('puts a note naming a line on that line only', () => {
    expect(lineNotes(cloak, [note('Turn the weave', 'Turn the weave'), note('Telepathy', 'Borrowed eyes')], named)).toEqual([[], [], ['Turn the weave'], ['Telepathy']]);
  });

  it('puts a note on every line going by the name it names', () => {
    expect(lineNotes([line('Rage'), line('Rage', 'bonus'), line('End rage', 'free')], [note('Damage', 'Rage')], ['Rage', 'End rage'])).toEqual([
      ['Damage'],
      ['Damage'],
      [],
    ]);
  });

  it('puts a note naming no line on the first line only', () => {
    expect(lineNotes(cloak, [note('Cloak')], named)).toEqual([['Cloak'], [], [], []]);
  });

  it('takes the first line in the order of the groups, not of the effects', () => {
    const lines = [line('Step', 'free'), line('Dash', 'bonus'), line('Parry', 'reaction'), line('Strike')];
    expect(lineNotes(lines, [note('Ki')], ['Step', 'Dash', 'Parry', 'Strike'])).toEqual([[], [], [], ['Ki']]);
    expect(lineNotes(lines.slice(0, 3), [note('Ki')], ['Step', 'Dash', 'Parry'])).toEqual([[], ['Ki'], []]);
  });

  it('puts a note naming a line the entry no longer has on the first line', () => {
    expect(lineNotes(cloak, [note('Gone', 'Steer the current')], named)).toEqual([['Gone'], [], [], []]);
  });

  it('shows a note whose line is the entry\'s but not shown now nowhere', () => {
    expect(lineNotes(cloak.slice(0, 2), [note('Turn the weave', 'Turn the weave')], named)).toEqual([[], []]);
  });

  it('keeps a single line with all its notes, in their order', () => {
    expect(lineNotes([line('Rage', 'bonus')], [note('Rage damage'), note('Roar', 'Rage')], ['Rage'])).toEqual([['Rage damage', 'Roar']]);
  });

  it('has nothing to give without lines', () => {
    expect(lineNotes([], [note('Rage damage')], [])).toEqual([]);
  });
});

describe('sheetLineNotes', () => {
  const HOOD = 'cloak#hood-up';
  const DUPLICATE = 'tide#riptide';
  const starting = (name: string, starts: string | null = null, type: ActionType = 'action') => ({ type, name, starts });
  const held = (label: string, state: string | null, named?: string) => ({ line: named, state, note: label });
  const cloak = (notes: ReturnType<typeof held>[], lines = [starting('Draw the hood', HOOD), starting('Hide', null, 'bonus'), starting('Borrowed eyes')]) => ({
    lines,
    notes,
    named: ['Draw the hood', 'Hide', 'Borrowed eyes'],
  });
  const tide = { lines: [starting('Riptide', DUPLICATE)], notes: [], named: ['Riptide'] };

  it("puts a note held in another entry's state and naming no line on the line starting that state", () => {
    expect(sheetLineNotes([cloak([held('Concentration', DUPLICATE)]), tide])).toEqual([[[], [], []], [['Concentration']]]);
  });

  it('puts such a note naming a line its entry no longer has on the starting line too', () => {
    expect(sheetLineNotes([cloak([held('Concentration', DUPLICATE, 'Gone')]), tide])).toEqual([[[], [], []], [['Concentration']]]);
  });

  it('keeps a note held in a state on the line it names', () => {
    expect(sheetLineNotes([cloak([held('Telepathy', DUPLICATE, 'Borrowed eyes')]), tide])).toEqual([[[], [], ['Telepathy']], [[]]]);
  });

  it("puts a note held in the entry's own state on the line starting it", () => {
    expect(sheetLineNotes([cloak([held('Cloak', null), held('Hood up', HOOD)], [starting('Draw the hood'), starting('Pull up hood', HOOD, 'bonus')])])).toEqual([
      [['Cloak'], ['Hood up']],
    ]);
  });

  it('puts a note held in a state from an entry without lines on the line starting that state', () => {
    const ring = { lines: [], notes: [held('Concentration', DUPLICATE)], named: [] };
    expect(sheetLineNotes([ring, tide])).toEqual([[], [['Concentration']]]);
  });

  it("puts the note on the entry's first line while no shown line starts its state", () => {
    expect(sheetLineNotes([cloak([held('Concentration', DUPLICATE)])])).toEqual([[['Concentration'], [], []]]);
  });

  it('puts the note on every shown line starting its state, after the notes of their own', () => {
    const shadow = { lines: [starting('Cast shadow', DUPLICATE, 'bonus')], notes: [held('Shadow', null)], named: ['Cast shadow'] };
    expect(sheetLineNotes([tide, shadow, cloak([held('Concentration', DUPLICATE)])])).toEqual([
      [['Concentration']],
      [['Shadow', 'Concentration']],
      [[], [], []],
    ]);
  });
});
