import { describe, expect, it } from 'vitest';
import type { FieldIssue } from './characterInput';
import { choiceIdsFor } from './choiceIds';
import { blankEffectForm, dropChoices, effectFormFrom, parseEffectForm, type EffectForm, type EffectFormIssues, type FormOf, type ReferenceForm } from './effectForm';
import { lineNames, type Effect } from './effects';

function form<K extends 'note' | 'action' | 'stateChange'>(kind: K, patch: Partial<FormOf<K>>): EffectForm {
  return { ...blankEffectForm(kind), ...patch };
}

const own = (id: string): ReferenceForm => ({ of: 'own', owner: null, id });
const other = (owner: string | null, id: string | null): ReferenceForm => ({ of: 'other', owner, id });
const steps = (value: string) => [{ level: '1', value }];
const RIPTIDE = 'tide-channel-divinity-riptide';

describe('a note in a state', () => {
  it.each<[string, EffectForm, Effect]>([
    [
      'its own',
      form('note', { label: 'Hood up', steps: steps('Hard to see.'), state: own('hood-up') }),
      { kind: 'note', label: 'Hood up', perLevel: ['Hard to see.'], state: '#hood-up' },
    ],
    [
      "another entry's",
      form('note', { label: 'Shadow', steps: steps('Telepathy.'), state: other(RIPTIDE, 'riptide') }),
      { kind: 'note', label: 'Shadow', perLevel: ['Telepathy.'], state: `${RIPTIDE}#riptide` },
    ],
    ['none', form('note', { label: 'Glow', steps: steps('Light.') }), { kind: 'note', label: 'Glow', perLevel: ['Light.'] }],
  ])('saves %s and reads back', (_label, noteForm, effect) => {
    expect(parseEffectForm(noteForm)).toEqual({ ok: true, effect });
    expect(effectFormFrom(effect)).toEqual(noteForm);
  });

  it('wants the entry and the state picked', () => {
    expect(parseEffectForm(form('note', { label: 'Shadow', steps: steps('Dark.'), state: other(null, null) }))).toEqual({
      ok: false,
      issues: { 'state.entry': { kind: 'notPicked' } },
      refused: false,
    });
    expect(parseEffectForm(form('note', { label: 'Shadow', steps: steps('Dark.'), state: other(RIPTIDE, null) }))).toEqual({
      ok: false,
      issues: { state: { kind: 'notPicked' } },
      refused: false,
    });
  });
});

describe('the line a note goes with', () => {
  it.each<[string, EffectForm, Effect]>([
    ['a line', form('note', { label: 'Glow', steps: steps('Light.'), line: 'Turn the weave' }), { kind: 'note', label: 'Glow', perLevel: ['Light.'], line: 'Turn the weave' }],
    ['no line', form('note', { label: 'Glow', steps: steps('Light.'), line: '' }), { kind: 'note', label: 'Glow', perLevel: ['Light.'] }],
    [
      'a line and a state',
      form('note', { label: 'Telepathy', steps: steps('Command it.'), line: 'Borrowed eyes', state: other(RIPTIDE, 'riptide') }),
      { kind: 'note', label: 'Telepathy', perLevel: ['Command it.'], line: 'Borrowed eyes', state: `${RIPTIDE}#riptide` },
    ],
  ])('saves %s and reads back', (_label, noteForm, effect) => {
    expect(parseEffectForm(noteForm)).toEqual({ ok: true, effect });
    expect(effectFormFrom(effect)).toEqual(noteForm);
  });

  it('offers a line the entry no longer has first, marked gone, then its lines', () => {
    expect(dropChoices(['Fly'], ['Draw the hood', 'Turn the weave'])).toEqual([
      { name: 'Fly', gone: true },
      { name: 'Draw the hood', gone: false },
      { name: 'Turn the weave', gone: false },
    ]);
    expect(dropChoices(['Turn the weave'], ['Draw the hood', 'Turn the weave']).filter((choice) => choice.gone)).toEqual([]);
  });
});

describe('a line off in a state', () => {
  it.each<[string, EffectForm, Effect]>([
    [
      "another entry's",
      form('action', { type: 'bonus', name: 'Change look', unlessState: other(RIPTIDE, 'riptide') }),
      { kind: 'action', type: 'bonus', name: 'Change look', unlessState: `${RIPTIDE}#riptide` },
    ],
    [
      'its own beside the state it starts',
      form('action', { type: 'action', name: 'Hood up', starts: own('hood-up'), unlessState: own('veil') }),
      { kind: 'action', type: 'action', name: 'Hood up', starts: '#hood-up', unlessState: '#veil' },
    ],
  ])('saves %s and reads back', (_label, actionForm, effect) => {
    expect(parseEffectForm(actionForm)).toEqual({ ok: true, effect });
    expect(effectFormFrom(effect)).toEqual(actionForm);
  });

  it.each<[string, EffectForm, EffectFormIssues]>([
    ['the state it needs', form('action', { state: own('cloak'), unlessState: own('cloak') }), { unlessState: { kind: 'effectRule', rule: 'offInOwnState' } }],
    ['the state it starts', form('action', { starts: own('hood-up'), unlessState: own('hood-up') }), { unlessState: { kind: 'effectRule', rule: 'offInStarted' } }],
    ['an entry not picked', form('action', { unlessState: other(null, null) }), { 'unlessState.entry': { kind: 'notPicked' } }],
    ['a state not picked', form('action', { unlessState: other(RIPTIDE, null) }), { unlessState: { kind: 'notPicked' } }],
  ])('refuses %s', (_label, actionForm, issues) => {
    expect(parseEffectForm(actionForm)).toEqual({ ok: false, issues, refused: false });
  });

  it('refuses a state around the one it needs or starts, as far as the entry shows, and takes any other', () => {
    const ids = choiceIdsFor(
      [
        [
          { kind: 'state', id: 'rage', name: 'Rage' },
          { kind: 'state', id: 'form', name: 'Form', within: '#rage' },
          { kind: 'state', id: 'claws', name: 'Claws', within: '#form' },
          { kind: 'state', id: 'storm', name: 'Storm', within: 'barbarian#raging' },
        ],
      ],
      [],
      'entry',
    );
    const offIn = (state: ReferenceForm, unlessState: ReferenceForm) => parseEffectForm(form('action', { state, unlessState }), ids);
    const enclosing = { ok: false, issues: { unlessState: { kind: 'effectRule', rule: 'offInEnclosing' } }, refused: false };
    expect(offIn(own('form'), own('rage'))).toEqual(enclosing);
    expect(offIn(own('claws'), own('rage'))).toEqual(enclosing);
    expect(offIn(own('storm'), other('barbarian', 'raging'))).toEqual(enclosing);
    expect(offIn(own('rage'), own('form')).ok).toBe(true);
    expect(offIn(other('barbarian', 'form'), other('barbarian', 'raging')).ok).toBe(true);
    const startsOffIn = (starts: ReferenceForm, unlessState: ReferenceForm) => parseEffectForm(form('action', { starts, unlessState }), ids);
    expect(startsOffIn(own('form'), own('rage'))).toEqual(enclosing);
    expect(startsOffIn(own('claws'), own('rage'))).toEqual(enclosing);
    expect(startsOffIn(own('storm'), other('barbarian', 'raging'))).toEqual(enclosing);
    expect(startsOffIn(own('rage'), own('form')).ok).toBe(true);
  });
});

describe('a state change', () => {
  it('starts on another entry, with nothing picked', () => {
    expect(blankEffectForm('stateChange')).toEqual({ kind: 'stateChange', from: '', target: other(null, null), lasts: '', drops: [] });
  });

  it.each<[string, EffectForm, Effect]>([
    [
      'with the lines it drops',
      form('stateChange', { target: other(RIPTIDE, 'riptide'), lasts: ' 10 minutes ', drops: ['Steer the current'] }),
      { kind: 'stateChange', of: `${RIPTIDE}#riptide`, lasts: '10 minutes', drops: ['Steer the current'] },
    ],
    [
      'without lines, from a level',
      form('stateChange', { target: other(RIPTIDE, 'riptide'), lasts: '1 hour', from: '6' }),
      { kind: 'stateChange', of: `${RIPTIDE}#riptide`, lasts: '1 hour', from: 6 },
    ],
  ])('saves %s', (_label, changeForm, effect) => {
    expect(parseEffectForm(changeForm)).toEqual({ ok: true, effect });
    expect(parseEffectForm(effectFormFrom(effect))).toEqual({ ok: true, effect });
  });

  it.each<[string, Partial<FormOf<'stateChange'>>, Partial<Record<string, FieldIssue>>]>([
    ['nothing filled in', {}, { 'target.entry': { kind: 'notPicked' }, lasts: { kind: 'noText' } }],
    ['no state picked', { target: other(RIPTIDE, null), lasts: '1 hour' }, { target: { kind: 'notPicked' } }],
    ['a duration too long', { target: other(RIPTIDE, 'riptide'), lasts: 'x'.repeat(101) }, { lasts: { kind: 'tooLong', max: 100 } }],
  ])('refuses %s', (_label, patch, issues) => {
    expect(parseEffectForm(form('stateChange', patch))).toEqual({ ok: false, issues, refused: false });
  });
});

describe('dropChoices', () => {
  it('offers the names the entry no longer shows first, marked gone, then its lines', () => {
    expect(dropChoices(['Steer the current', 'Fly'], ['Riptide', 'Steer the current'])).toEqual([
      { name: 'Fly', gone: true },
      { name: 'Riptide', gone: false },
      { name: 'Steer the current', gone: false },
    ]);
  });
});

describe('lineNames', () => {
  it('names each line once, a line without a name by its entry', () => {
    expect(
      lineNames({
        name: 'Riptide',
        effects: [
          { kind: 'state', id: 'riptide', name: 'Riptide' },
          { kind: 'action', type: 'action', starts: '#riptide' },
          { kind: 'action', type: 'bonus', name: 'Steer the current' },
          { kind: 'action', type: 'reaction', name: 'Steer the current' },
        ],
      }),
    ).toEqual(['Riptide', 'Steer the current']);
  });
});
