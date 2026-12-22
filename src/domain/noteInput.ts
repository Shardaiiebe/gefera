import { parseTextField, type FieldIssue, type FieldResult } from './characterInput';
import { isAbout, NOTE_LIMITS, parseSessionDate, type Note, type NoteAbout, type NoteChange } from './note';

export const NOTE_KINDS = [
  'campaign',
  'session',
  'place',
  'item',
  'partyMember',
  'character',
] as const satisfies readonly NoteAbout['kind'][];

export type NoteKind = (typeof NOTE_KINDS)[number];

export interface NoteFields {
  title: string;
  text: string;
  about: NoteAbout;
}

export interface NoteForm {
  title: string;
  text: string;
  kind: NoteKind;
  subjectId: string;
  date: string;
}

export const NOTE_FORM_FIELDS = ['title', 'text', 'subject', 'date'] as const;

export type NoteFormField = (typeof NOTE_FORM_FIELDS)[number];

export type NoteFormIssues = Partial<Record<NoteFormField, FieldIssue>>;

export type NoteFormResult = { ok: true; fields: NoteFields } | { ok: false; issues: NoteFormIssues };

export function localDateText(time: number): string {
  const date = new Date(time);
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function noteForm({ title, text, about }: NoteFields, today: string): NoteForm {
  return {
    title,
    text,
    kind: about.kind,
    subjectId: 'id' in about ? about.id : '',
    date: about.kind === 'session' ? about.date : today,
  };
}

function parseText(text: string): FieldResult<string> {
  const parsed = parseTextField(text, NOTE_LIMITS.textMaxLength);
  return parsed.ok && parsed.value === '' ? { ok: false, issue: { kind: 'noText' } } : parsed;
}

type AboutResult = { ok: true; about: NoteAbout } | { ok: false; field: NoteFormField; issue: FieldIssue };

function parseAbout(form: NoteForm): AboutResult {
  switch (form.kind) {
    case 'campaign':
      return { ok: true, about: { kind: 'campaign' } };
    case 'session': {
      const date = parseSessionDate(form.date.trim());
      return date.ok
        ? { ok: true, about: { kind: 'session', date: date.value } }
        : { ok: false, field: 'date', issue: { kind: 'sessionDate' } };
    }
    default:
      return form.subjectId === ''
        ? { ok: false, field: 'subject', issue: { kind: 'noSubject' } }
        : { ok: true, about: { kind: form.kind, id: form.subjectId } };
  }
}

export function parseNoteForm(form: NoteForm): NoteFormResult {
  const title = parseTextField(form.title, NOTE_LIMITS.titleMaxLength);
  const text = parseText(form.text);
  const about = parseAbout(form);
  if (title.ok && text.ok && about.ok) {
    return { ok: true, fields: { title: title.value, text: text.value, about: about.about } };
  }
  const issues: NoteFormIssues = {};
  if (!title.ok) {
    issues.title = title.issue;
  }
  if (!text.ok) {
    issues.text = text.issue;
  }
  if (!about.ok) {
    issues[about.field] = about.issue;
  }
  return { ok: false, issues };
}

export function firstNoteIssue(issues: NoteFormIssues): NoteFormField | undefined {
  return NOTE_FORM_FIELDS.find((field) => issues[field] !== undefined);
}

export function noteChanges(note: Note, fields: NoteFields): NoteChange[] {
  const changes: NoteChange[] = [];
  if (fields.title !== note.title) {
    changes.push({ field: 'title', value: fields.title });
  }
  if (fields.text !== note.text) {
    changes.push({ field: 'text', value: fields.text });
  }
  if (!isAbout(note, fields.about)) {
    changes.push({ field: 'about', value: fields.about });
  }
  return changes;
}

export function withoutNoteIssues(issues: NoteFormIssues, fields: readonly NoteFormField[]): NoteFormIssues {
  const rest: NoteFormIssues = {};
  for (const key of NOTE_FORM_FIELDS) {
    const issue = issues[key];
    if (!fields.includes(key) && issue !== undefined) {
      rest[key] = issue;
    }
  }
  return rest;
}
