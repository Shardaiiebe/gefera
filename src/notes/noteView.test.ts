import { describe, expect, it } from 'vitest';
import { newNote, type Note, type NoteAbout } from '@/domain/note';
import { i18n } from '@/i18n/i18n';
import {
  choiceText,
  filterNotes,
  matchesFilter,
  NOTE_FILTERS,
  noteDateText,
  noteHeading,
  noteListStatus,
  noteSubjectText,
} from './noteView';

const t = i18n.t;

function note(id: string, about: NoteAbout): Note {
  return newNote({ id, campaignId: 'k1', about, title: '', text: 'Text', now: 1 });
}

const notes = [
  note('a', { kind: 'campaign' }),
  note('b', { kind: 'session', date: '2026-12-05' }),
  note('c', { kind: 'place', id: 'inn' }),
  note('d', { kind: 'item', id: 'rope' }),
  note('e', { kind: 'partyMember', id: 'brom' }),
  note('f', { kind: 'character', id: 'veylan' }),
  note('g', { kind: 'place', id: 'ship' }),
];

describe('filterNotes', () => {
  it('keeps every note for All, in the same order', () => {
    expect(filterNotes(notes, 'all')).toEqual(notes);
  });

  it.each<[(typeof NOTE_FILTERS)[number], string[]]>([
    ['campaign', ['a']],
    ['session', ['b']],
    ['place', ['c', 'g']],
    ['item', ['d']],
    ['partyMember', ['e']],
    ['character', ['f']],
  ])('keeps only notes about a %s', (filter, ids) => {
    expect(filterNotes(notes, filter).map((kept) => kept.id)).toEqual(ids);
  });

  it('has a filter for All and each kind', () => {
    expect(NOTE_FILTERS).toEqual(['all', 'campaign', 'session', 'place', 'item', 'partyMember', 'character']);
    expect(matchesFilter('place', { kind: 'item', id: 'x' })).toBe(false);
  });
});

describe('noteHeading', () => {
  it('uses the title', () => {
    expect(noteHeading({ title: 'Plot', text: 'The plot thickens' })).toBe('Plot');
  });

  it('uses the first line of the text without a title', () => {
    expect(noteHeading({ title: '', text: 'Rooms are cheap  \r\nAsk for Bree' })).toBe('Rooms are cheap');
    expect(noteHeading({ title: '', text: 'One line' })).toBe('One line');
  });
});

describe('noteSubjectText', () => {
  it('says what the note is about', () => {
    expect(noteSubjectText({ kind: 'campaign' }, null, t)).toBe('About the campaign');
    expect(noteSubjectText({ kind: 'session', date: '2026-12-05' }, null, t)).toBe('Session 2026-12-05');
    expect(noteSubjectText({ kind: 'place', id: 'inn' }, 'The Prancing Pony', t)).toBe('About The Prancing Pony');
  });

  it('names the kind while the name is not known', () => {
    expect(noteSubjectText({ kind: 'item', id: 'rope' }, null, t)).toBe('About an item');
    expect(noteSubjectText({ kind: 'partyMember', id: 'brom' }, null, t)).toBe('About a party member');
  });
});

describe('noteDateText', () => {
  const written = new Date(2026, 11, 5, 20, 0).getTime();

  it('gives the day it was written', () => {
    expect(noteDateText({ createdAt: written, updatedAt: written }, t)).toBe('Written 2026-12-05');
  });

  it('says when it was edited since', () => {
    expect(noteDateText({ createdAt: written, updatedAt: written + 1 }, t)).toBe('Written 2026-12-05 · edited');
  });
});

describe('choiceText', () => {
  it('says where an item is', () => {
    expect(choiceText({ id: 'r', name: 'Rope', owner: { kind: 'character', name: 'Veylan' } }, t)).toBe(
      'Rope on Veylan',
    );
    expect(choiceText({ id: 'c', name: 'Chest', owner: { kind: 'place', name: 'The Gilded Goose' } }, t)).toBe(
      'Chest at The Gilded Goose',
    );
    expect(choiceText({ id: 'i', name: 'The Gilded Goose', owner: null }, t)).toBe('The Gilded Goose');
  });
});

describe('noteListStatus', () => {
  it('says when the notes are loading, failed or empty', () => {
    expect(noteListStatus({ status: 'loading' }, 'Empty.', t)).toBe('Loading notes.');
    expect(noteListStatus({ status: 'failed' }, 'Empty.', t)).toBe('Could not load notes.');
    expect(noteListStatus({ status: 'ready', value: [] }, 'Empty.', t)).toBe('Empty.');
    expect(noteListStatus({ status: 'ready', value: [{}] }, 'Empty.', t)).toBeNull();
  });
});
