import { describe, expect, it } from 'vitest';
import { applyNoteChange, isAbout, newestFirst, newNote, parseSessionDate, type Note, type NoteAbout } from './note';

describe('parseSessionDate', () => {
  it.each(['2026-12-05', '2024-02-29', '2000-02-29', '0001-01-01', '9999-12-31'])('accepts %s', (text) => {
    expect(parseSessionDate(text)).toEqual({ ok: true, value: text });
  });

  it.each([
    '2026-02-30',
    '2023-02-29',
    '1900-02-29',
    '2026-04-31',
    '2026-13-01',
    '2026-00-10',
    '2026-01-00',
    '0000-01-01',
    '2026-1-5',
    ' 2026-01-05',
    '05-01-2026',
    '',
  ])('rejects "%s"', (text) => {
    expect(parseSessionDate(text)).toEqual({ ok: false });
  });
});

function note(id: string, about: NoteAbout, createdAt = 1): Note {
  return newNote({ id, campaignId: 'k1', about, title: '', text: 'Text', now: createdAt });
}

describe('newNote', () => {
  it('stores a copy of the subject and both times', () => {
    const about: NoteAbout = { kind: 'place', id: 'inn' };
    const created = newNote({ id: 'n1', campaignId: 'k1', about, title: 'Rooms', text: 'Two beds', now: 5 });
    expect(created).toEqual({
      id: 'n1',
      campaignId: 'k1',
      title: 'Rooms',
      text: 'Two beds',
      about,
      createdAt: 5,
      updatedAt: 5,
    });
    expect(created.about).not.toBe(about);
  });
});

describe('applyNoteChange', () => {
  it('changes the title, the text or the subject and the updated time', () => {
    const base = note('n1', { kind: 'campaign' });
    expect(applyNoteChange(base, { field: 'title', value: 'Plot' }, 9)).toEqual({ ...base, title: 'Plot', updatedAt: 9 });
    expect(applyNoteChange(base, { field: 'text', value: 'More' }, 9)).toEqual({ ...base, text: 'More', updatedAt: 9 });
    expect(applyNoteChange(base, { field: 'about', value: { kind: 'session', date: '2026-12-05' } }, 9)).toEqual({
      ...base,
      about: { kind: 'session', date: '2026-12-05' },
      updatedAt: 9,
    });
  });
});

describe('isAbout', () => {
  it.each<[string, NoteAbout, NoteAbout, boolean]>([
    ['the campaign', { kind: 'campaign' }, { kind: 'campaign' }, true],
    ['the same session', { kind: 'session', date: '2026-12-05' }, { kind: 'session', date: '2026-12-05' }, true],
    ['another session', { kind: 'session', date: '2026-12-05' }, { kind: 'session', date: '2026-12-06' }, false],
    ['the same place', { kind: 'place', id: 'inn' }, { kind: 'place', id: 'inn' }, true],
    ['another place', { kind: 'place', id: 'inn' }, { kind: 'place', id: 'ship' }, false],
    ['an item with the id of a place', { kind: 'place', id: 'x' }, { kind: 'item', id: 'x' }, false],
    ['the campaign for a session note', { kind: 'session', date: '2026-12-05' }, { kind: 'campaign' }, false],
  ])('matches %s: %s', (_label, subject, about, expected) => {
    expect(isAbout(note('n', subject), about)).toBe(expected);
  });
});

describe('newestFirst', () => {
  it('sorts by creation time, newest first, then by id from last to first', () => {
    const notes = [
      note('a', { kind: 'campaign' }, 1),
      note('b', { kind: 'campaign' }, 3),
      note('c', { kind: 'campaign' }, 1),
    ];
    expect(notes.sort(newestFirst).map((entry) => entry.id)).toEqual(['b', 'c', 'a']);
  });
});
