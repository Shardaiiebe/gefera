export const NOTE_SUBJECT_KINDS = ['place', 'item', 'partyMember', 'character'] as const;

export type NoteSubjectKind = (typeof NOTE_SUBJECT_KINDS)[number];

export type NoteAbout =
  | { kind: 'campaign' }
  | { kind: 'session'; date: string }
  | { kind: NoteSubjectKind; id: string };

export interface Note {
  id: string;
  campaignId: string;
  title: string;
  text: string;
  about: NoteAbout;
  createdAt: number;
  updatedAt: number;
}

export const NOTE_LIMITS = { titleMaxLength: 100, textMaxLength: 20_000 } as const;

export type NoteChange =
  | { field: 'title' | 'text'; value: string }
  | { field: 'about'; value: NoteAbout };

export function newNote({
  id,
  campaignId,
  about,
  title,
  text,
  now,
}: {
  id: string;
  campaignId: string;
  about: NoteAbout;
  title: string;
  text: string;
  now: number;
}): Note {
  return { id, campaignId, title, text, about: { ...about }, createdAt: now, updatedAt: now };
}

export function applyNoteChange(note: Note, change: NoteChange, now: number): Note {
  return change.field === 'about'
    ? { ...note, about: { ...change.value }, updatedAt: now }
    : { ...note, [change.field]: change.value, updatedAt: now };
}

export function isAbout(note: Note, about: NoteAbout): boolean {
  if (note.about.kind !== about.kind) {
    return false;
  }
  if (note.about.kind === 'campaign') {
    return true;
  }
  if (note.about.kind === 'session') {
    return 'date' in about && note.about.date === about.date;
  }
  return 'id' in about && note.about.id === about.id;
}

const SESSION_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseSessionDate(text: string): { ok: true; value: string } | { ok: false } {
  const match = SESSION_DATE.exec(text);
  if (match === null) {
    return { ok: false };
  }
  const [year, month, day] = match.slice(1).map((part) => Number.parseInt(part, 10));
  if (year === undefined || month === undefined || day === undefined) {
    return { ok: false };
  }
  return year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month)
    ? { ok: true, value: text }
    : { ok: false };
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    return isLeapYear(year) ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function newestFirst(a: Note, b: Note): number {
  if (a.createdAt !== b.createdAt) {
    return b.createdAt - a.createdAt;
  }
  if (a.id === b.id) {
    return 0;
  }
  return a.id < b.id ? 1 : -1;
}
