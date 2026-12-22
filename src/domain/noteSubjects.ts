import type { Holder } from './inventory';
import type { Note, NoteAbout, NoteSubjectKind } from './note';
import { NOTE_KINDS, type NoteForm, type NoteKind } from './noteInput';

interface Named {
  id: string;
  name: string;
}

export interface NoteSubjectRecords {
  characters: readonly (Named & { archived: boolean })[];
  places: readonly Named[];
  partyMembers: readonly Named[];
  items: readonly (Named & { holder: Holder })[];
}

export const NO_SUBJECTS: NoteSubjectRecords = { characters: [], places: [], partyMembers: [], items: [] };

export interface SubjectOwner {
  kind: 'character' | 'place';
  name: string;
}

export interface SubjectChoice {
  id: string;
  name: string;
  // Where an item is, so two items with the same name can be told apart.
  owner: SubjectOwner | null;
}

function plain({ id, name }: Named): SubjectChoice {
  return { id, name, owner: null };
}

interface RootHolder {
  kind: SubjectOwner['kind'];
  id: string;
}

function rootHolder(holder: Holder, records: NoteSubjectRecords): RootHolder | null {
  let root: Holder | undefined = holder;
  if (holder.kind === 'container') {
    const containerId = holder.id;
    root = records.items.find((item) => item.id === containerId)?.holder;
  }
  return root === undefined || root.kind === 'container' ? null : { kind: root.kind, id: root.id };
}

function itemOwner(holder: Holder, records: NoteSubjectRecords): SubjectOwner | null {
  const root = rootHolder(holder, records);
  if (root === null) {
    return null;
  }
  const owner =
    root.kind === 'character'
      ? records.characters.find((character) => character.id === root.id)
      : records.places.find((place) => place.id === root.id);
  return owner === undefined ? null : { kind: root.kind, name: owner.name };
}

function isArchivedCharacter(id: string, records: NoteSubjectRecords): boolean {
  return records.characters.some((character) => character.id === id && character.archived);
}

function heldByArchived(holder: Holder, records: NoteSubjectRecords): boolean {
  const root = rootHolder(holder, records);
  return root?.kind === 'character' && isArchivedCharacter(root.id, records);
}

function isCurrent(kind: NoteSubjectKind, id: string, current: NoteAbout | null): boolean {
  return current?.kind === kind && current.id === id;
}

// Archived characters and the items they hold are left out, unless the note is already about one.
export function subjectChoices(
  kind: NoteSubjectKind,
  records: NoteSubjectRecords,
  current: NoteAbout | null,
): SubjectChoice[] {
  switch (kind) {
    case 'place':
      return records.places.map(plain);
    case 'partyMember':
      return records.partyMembers.map(plain);
    case 'character':
      return records.characters
        .filter((character) => !character.archived || isCurrent('character', character.id, current))
        .map(plain);
    case 'item':
      return records.items
        .filter((item) => !heldByArchived(item.holder, records) || isCurrent('item', item.id, current))
        .map((item) => ({ id: item.id, name: item.name, owner: itemOwner(item.holder, records) }));
  }
}

// Like the archived character's own Notes tab, notes about it or an item it holds are read-only.
export function noteIsEditable(note: Note, records: NoteSubjectRecords): boolean {
  const { about } = note;
  if (about.kind === 'character') {
    return !isArchivedCharacter(about.id, records);
  }
  if (about.kind === 'item') {
    const item = records.items.find((candidate) => candidate.id === about.id);
    return item === undefined || !heldByArchived(item.holder, records);
  }
  return true;
}

export function aboutKinds(records: NoteSubjectRecords, current: NoteAbout | null): NoteKind[] {
  return NOTE_KINDS.filter(
    (kind) =>
      kind === 'campaign' ||
      kind === 'session' ||
      kind === current?.kind ||
      subjectChoices(kind, records, current).length > 0,
  );
}

export function subjectName(about: NoteAbout, records: NoteSubjectRecords): string | null {
  if (!('id' in about)) {
    return null;
  }
  const list: readonly Named[] =
    about.kind === 'place'
      ? records.places
      : about.kind === 'item'
        ? records.items
        : about.kind === 'partyMember'
          ? records.partyMembers
          : records.characters;
  return list.find((record) => record.id === about.id)?.name ?? null;
}

// A new note starts on the kind being looked at, or on today's session.
export function newNoteAbout(kind: NoteKind | null, records: NoteSubjectRecords, today: string): NoteAbout {
  if (kind === 'campaign') {
    return { kind: 'campaign' };
  }
  if (kind === null || kind === 'session') {
    return { kind: 'session', date: today };
  }
  const first = subjectChoices(kind, records, null)[0];
  return first === undefined ? { kind: 'session', date: today } : { kind, id: first.id };
}

// Picking another kind picks the note's own subject again, or else the first of that kind.
export function withKind(
  form: NoteForm,
  kind: NoteKind,
  records: NoteSubjectRecords,
  current: NoteAbout | null,
): NoteForm {
  if (kind === 'campaign' || kind === 'session') {
    return { ...form, kind, subjectId: '' };
  }
  const subjectId =
    current !== null && 'id' in current && current.kind === kind
      ? current.id
      : (subjectChoices(kind, records, current)[0]?.id ?? '');
  return { ...form, kind, subjectId };
}
