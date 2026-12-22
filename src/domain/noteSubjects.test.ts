import { describe, expect, it } from 'vitest';
import type { Note, NoteAbout } from './note';
import {
  aboutKinds,
  newNoteAbout,
  NO_SUBJECTS,
  noteIsEditable,
  subjectChoices,
  subjectName,
  withKind,
  type NoteSubjectRecords,
} from './noteSubjects';

const records: NoteSubjectRecords = {
  characters: [
    { id: 'veylan', name: 'Veylan', archived: false },
    { id: 'old', name: 'Old', archived: true },
  ],
  places: [{ id: 'inn', name: 'The Gilded Goose' }],
  partyMembers: [{ id: 'brom', name: 'Brom' }],
  items: [
    { id: 'pack', name: 'Backpack', holder: { kind: 'character', id: 'veylan' } },
    { id: 'rope', name: 'Rope', holder: { kind: 'container', id: 'pack' } },
    { id: 'chest', name: 'Chest', holder: { kind: 'place', id: 'inn' } },
    { id: 'lost', name: 'Lost', holder: { kind: 'container', id: 'gone' } },
    { id: 'sack', name: 'Sack', holder: { kind: 'character', id: 'old' } },
    { id: 'coin', name: 'Coin', holder: { kind: 'container', id: 'sack' } },
  ],
};

describe('subjectChoices', () => {
  it('lists places and party members by name', () => {
    expect(subjectChoices('place', records, null)).toEqual([{ id: 'inn', name: 'The Gilded Goose', owner: null }]);
    expect(subjectChoices('partyMember', records, null)).toEqual([{ id: 'brom', name: 'Brom', owner: null }]);
  });

  it('leaves out archived characters unless the note is about one', () => {
    expect(subjectChoices('character', records, null).map((choice) => choice.id)).toEqual(['veylan']);
    expect(subjectChoices('character', records, { kind: 'character', id: 'old' }).map((choice) => choice.id)).toEqual([
      'veylan',
      'old',
    ]);
  });

  it('says where each item is, through its container', () => {
    expect(subjectChoices('item', records, null)).toEqual([
      { id: 'pack', name: 'Backpack', owner: { kind: 'character', name: 'Veylan' } },
      { id: 'rope', name: 'Rope', owner: { kind: 'character', name: 'Veylan' } },
      { id: 'chest', name: 'Chest', owner: { kind: 'place', name: 'The Gilded Goose' } },
      { id: 'lost', name: 'Lost', owner: null },
    ]);
  });

  it('leaves out items held by archived characters unless the note is about one', () => {
    expect(subjectChoices('item', records, null).map((choice) => choice.id)).not.toContain('sack');
    expect(subjectChoices('item', records, { kind: 'item', id: 'coin' })).toContainEqual({
      id: 'coin',
      name: 'Coin',
      owner: { kind: 'character', name: 'Old' },
    });
    expect(subjectChoices('item', records, { kind: 'item', id: 'coin' }).map((choice) => choice.id)).not.toContain(
      'sack',
    );
  });
});

describe('noteIsEditable', () => {
  function noteAbout(about: NoteAbout): Note {
    return { id: 'n', campaignId: 'c', title: '', text: 'Text', about, createdAt: 0, updatedAt: 0 };
  }

  it('makes notes about an archived character or the items it holds read-only', () => {
    expect(noteIsEditable(noteAbout({ kind: 'character', id: 'old' }), records)).toBe(false);
    expect(noteIsEditable(noteAbout({ kind: 'item', id: 'sack' }), records)).toBe(false);
    expect(noteIsEditable(noteAbout({ kind: 'item', id: 'coin' }), records)).toBe(false);
  });

  it('keeps every other note editable', () => {
    expect(noteIsEditable(noteAbout({ kind: 'character', id: 'veylan' }), records)).toBe(true);
    expect(noteIsEditable(noteAbout({ kind: 'item', id: 'rope' }), records)).toBe(true);
    expect(noteIsEditable(noteAbout({ kind: 'item', id: 'chest' }), records)).toBe(true);
    expect(noteIsEditable(noteAbout({ kind: 'item', id: 'lost' }), records)).toBe(true);
    expect(noteIsEditable(noteAbout({ kind: 'place', id: 'inn' }), records)).toBe(true);
    expect(noteIsEditable(noteAbout({ kind: 'campaign' }), records)).toBe(true);
    expect(noteIsEditable(noteAbout({ kind: 'session', date: '2026-12-05' }), records)).toBe(true);
  });
});

describe('aboutKinds', () => {
  it('offers only kinds with something to pick', () => {
    expect(aboutKinds(NO_SUBJECTS, null)).toEqual(['campaign', 'session']);
    expect(aboutKinds(records, null)).toEqual(['campaign', 'session', 'place', 'item', 'partyMember', 'character']);
    expect(
      aboutKinds(
        {
          ...NO_SUBJECTS,
          characters: [{ id: 'old', name: 'Old', archived: true }],
          items: [{ id: 'sack', name: 'Sack', holder: { kind: 'character', id: 'old' } }],
        },
        null,
      ),
    ).toEqual(['campaign', 'session']);
  });

  it('keeps the kind of the note being edited', () => {
    expect(aboutKinds(NO_SUBJECTS, { kind: 'item', id: 'rope' })).toEqual(['campaign', 'session', 'item']);
  });
});

describe('subjectName', () => {
  it('finds the name of what the note is about', () => {
    expect(subjectName({ kind: 'item', id: 'rope' }, records)).toBe('Rope');
    expect(subjectName({ kind: 'character', id: 'old' }, records)).toBe('Old');
    expect(subjectName({ kind: 'place', id: 'rope' }, records)).toBeNull();
    expect(subjectName({ kind: 'campaign' }, records)).toBeNull();
  });
});

describe('newNoteAbout', () => {
  it('starts on today’s session', () => {
    expect(newNoteAbout(null, records, '2026-12-05')).toEqual({ kind: 'session', date: '2026-12-05' });
    expect(newNoteAbout('session', records, '2026-12-05')).toEqual({ kind: 'session', date: '2026-12-05' });
  });

  it('starts on the kind being looked at', () => {
    expect(newNoteAbout('campaign', records, '2026-12-05')).toEqual({ kind: 'campaign' });
    expect(newNoteAbout('place', records, '2026-12-05')).toEqual({ kind: 'place', id: 'inn' });
  });

  it('skips items held by an archived character', () => {
    expect(newNoteAbout('item', { ...records, items: records.items.toReversed() }, '2026-12-05')).toEqual({
      kind: 'item',
      id: 'lost',
    });
  });

  it('falls back to the session when there is nothing of that kind', () => {
    expect(newNoteAbout('place', NO_SUBJECTS, '2026-12-05')).toEqual({ kind: 'session', date: '2026-12-05' });
  });
});

describe('withKind', () => {
  const form = { title: 'T', text: 'X', kind: 'campaign' as const, subjectId: '', date: '2026-12-05' };

  it('picks the first thing of the new kind', () => {
    expect(withKind(form, 'item', records, null)).toEqual({ ...form, kind: 'item', subjectId: 'pack' });
  });

  it('picks the note’s own subject again', () => {
    expect(withKind(form, 'item', records, { kind: 'item', id: 'rope' })).toEqual({
      ...form,
      kind: 'item',
      subjectId: 'rope',
    });
  });

  it('clears the subject for the campaign and a session', () => {
    expect(withKind({ ...form, kind: 'place', subjectId: 'inn' }, 'session', records, null)).toEqual({
      ...form,
      kind: 'session',
      subjectId: '',
    });
  });
});
