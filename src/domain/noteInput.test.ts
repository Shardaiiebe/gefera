import { describe, expect, it } from 'vitest';
import { newNote, NOTE_LIMITS } from './note';
import {
  firstNoteIssue,
  localDateText,
  noteChanges,
  noteForm,
  parseNoteForm,
  withoutNoteIssues,
  type NoteForm,
} from './noteInput';

describe('localDateText', () => {
  it('gives the local date as year, month and day', () => {
    expect(localDateText(new Date(2026, 11, 5, 23, 59).getTime())).toBe('2026-12-05');
    expect(localDateText(new Date(2027, 0, 1, 0, 0).getTime())).toBe('2027-01-01');
  });
});

describe('noteForm', () => {
  it('fills the session date from the note', () => {
    expect(noteForm({ title: 'T', text: 'X', about: { kind: 'session', date: '2026-11-01' } }, '2026-12-05')).toEqual({
      title: 'T',
      text: 'X',
      kind: 'session',
      subjectId: '',
      date: '2026-11-01',
    });
  });

  it('keeps the subject and offers today for a session', () => {
    expect(noteForm({ title: '', text: '', about: { kind: 'place', id: 'inn' } }, '2026-12-05')).toEqual({
      title: '',
      text: '',
      kind: 'place',
      subjectId: 'inn',
      date: '2026-12-05',
    });
  });
});

const form: NoteForm = { title: '', text: 'Text', kind: 'campaign', subjectId: '', date: '2026-12-05' };

describe('parseNoteForm', () => {
  it('trims the title and the text', () => {
    expect(parseNoteForm({ ...form, title: '  Plot ', text: '\n Rooms \n' })).toEqual({
      ok: true,
      fields: { title: 'Plot', text: 'Rooms', about: { kind: 'campaign' } },
    });
  });

  it('builds what the note is about', () => {
    expect(parseNoteForm({ ...form, kind: 'session', date: ' 2026-12-05 ' })).toMatchObject({
      ok: true,
      fields: { about: { kind: 'session', date: '2026-12-05' } },
    });
    expect(parseNoteForm({ ...form, kind: 'partyMember', subjectId: 'brom' })).toMatchObject({
      ok: true,
      fields: { about: { kind: 'partyMember', id: 'brom' } },
    });
  });

  it('asks for text', () => {
    expect(parseNoteForm({ ...form, text: '  \n ' })).toEqual({ ok: false, issues: { text: { kind: 'noText' } } });
  });

  it('refuses titles and texts that are too long', () => {
    const result = parseNoteForm({
      ...form,
      title: 'a'.repeat(NOTE_LIMITS.titleMaxLength + 1),
      text: 'a'.repeat(NOTE_LIMITS.textMaxLength + 1),
    });
    expect(result).toEqual({
      ok: false,
      issues: {
        title: { kind: 'tooLong', max: NOTE_LIMITS.titleMaxLength },
        text: { kind: 'tooLong', max: NOTE_LIMITS.textMaxLength },
      },
    });
  });

  it('refuses a session without a valid date and a subject without a choice', () => {
    expect(parseNoteForm({ ...form, kind: 'session', date: '2026-02-30' })).toEqual({
      ok: false,
      issues: { date: { kind: 'sessionDate' } },
    });
    expect(parseNoteForm({ ...form, kind: 'item', subjectId: '' })).toEqual({
      ok: false,
      issues: { subject: { kind: 'noSubject' } },
    });
  });
});

describe('firstNoteIssue', () => {
  it('follows the order of the form', () => {
    expect(firstNoteIssue({ date: { kind: 'sessionDate' }, text: { kind: 'noText' } })).toBe('text');
    expect(firstNoteIssue({})).toBeUndefined();
  });
});

describe('noteChanges', () => {
  const note = newNote({ id: 'n1', campaignId: 'k1', about: { kind: 'place', id: 'inn' }, title: 'T', text: 'X', now: 1 });

  it('lists only what changed', () => {
    expect(noteChanges(note, { title: 'T', text: 'X', about: { kind: 'place', id: 'inn' } })).toEqual([]);
    expect(noteChanges(note, { title: 'New', text: 'More', about: { kind: 'item', id: 'inn' } })).toEqual([
      { field: 'title', value: 'New' },
      { field: 'text', value: 'More' },
      { field: 'about', value: { kind: 'item', id: 'inn' } },
    ]);
  });
});

describe('withoutNoteIssues', () => {
  it('drops the issues of the given fields', () => {
    expect(
      withoutNoteIssues({ text: { kind: 'noText' }, date: { kind: 'sessionDate' }, subject: { kind: 'noSubject' } }, [
        'date',
        'subject',
      ]),
    ).toEqual({ text: { kind: 'noText' } });
  });
});
