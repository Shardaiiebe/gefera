import type { TFunction } from 'i18next';
import type { Note, NoteAbout } from '@/domain/note';
import { localDateText, NOTE_KINDS } from '@/domain/noteInput';
import type { SubjectChoice } from '@/domain/noteSubjects';
import type { LiveValue } from '@/hooks/liveValueState';

export const NOTE_FILTERS = ['all', ...NOTE_KINDS] as const;

export type NoteFilter = (typeof NOTE_FILTERS)[number];

export function matchesFilter(filter: NoteFilter, about: NoteAbout): boolean {
  return filter === 'all' || about.kind === filter;
}

export function filterNotes(notes: readonly Note[], filter: NoteFilter): Note[] {
  return notes.filter((note) => matchesFilter(filter, note.about));
}

// The title, or else the first line of the text; the row cuts it off with an ellipsis.
export function noteHeading(note: Pick<Note, 'title' | 'text'>): string {
  return note.title !== '' ? note.title : (note.text.split(/\r?\n/, 1)[0] ?? '').trim();
}

export function noteSubjectText(about: NoteAbout, name: string | null, t: TFunction): string {
  switch (about.kind) {
    case 'campaign':
      return t('notes.aboutCampaign');
    case 'session':
      return t('notes.session', { date: about.date });
    default:
      return name === null ? t(`notes.aboutUnknown.${about.kind}`) : t('notes.aboutName', { name });
  }
}

export function noteDateText(note: Pick<Note, 'createdAt' | 'updatedAt'>, t: TFunction): string {
  const date = localDateText(note.createdAt);
  return note.updatedAt === note.createdAt ? t('notes.written', { date }) : t('notes.writtenEdited', { date });
}

export function choiceText(choice: SubjectChoice, t: TFunction): string {
  if (choice.owner === null) {
    return choice.name;
  }
  return t(choice.owner.kind === 'character' ? 'notes.itemOn' : 'notes.itemAt', {
    name: choice.name,
    owner: choice.owner.name,
  });
}

// The line shown instead of the list, or null when there are notes to list.
export function noteListStatus(
  notes: LiveValue<readonly unknown[]>,
  emptyText: string,
  t: TFunction,
): string | null {
  switch (notes.status) {
    case 'loading':
      return t('notes.loading');
    case 'failed':
      return t('notes.loadFailed');
    case 'ready':
      return notes.value.length === 0 ? emptyText : null;
  }
}
