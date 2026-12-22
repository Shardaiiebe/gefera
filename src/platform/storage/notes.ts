import type { Campaign } from '@/domain/campaign';
import { isStorableNote } from '@/domain/backup';
import { newId } from '@/domain/id';
import { oldestFirst } from '@/domain/inventory';
import {
  applyNoteChange,
  isAbout,
  newestFirst,
  newNote,
  type Note,
  type NoteAbout,
  type NoteSubjectKind,
} from '@/domain/note';
import { noteChanges, type NoteFields } from '@/domain/noteInput';
import type { NoteSubjectRecords } from '@/domain/noteSubjects';
import { db } from './db';
import { live } from './live';
import { ofCampaign } from './queries';
import type { Subscribable } from './subscribable';

function subjectTable(kind: NoteSubjectKind) {
  switch (kind) {
    case 'place':
      return db.places;
    case 'item':
      return db.items;
    case 'partyMember':
      return db.partyMembers;
    case 'character':
      return db.characters;
  }
}

const SUBJECT_TABLES = [db.campaigns, db.places, db.items, db.partyMembers, db.characters] as const;

async function checkSubject(campaignId: string, about: NoteAbout): Promise<void> {
  const owner =
    'id' in about
      ? (await subjectTable(about.kind).get(about.id))?.campaignId
      : (await db.campaigns.get(campaignId))?.id;
  if (owner !== campaignId) {
    throw new Error(`The subject of this note is not in campaign ${campaignId}.`);
  }
}

function storable(note: Note): Note {
  if (!isStorableNote(note)) {
    throw new Error('Invalid note.');
  }
  return note;
}

async function getNote(id: string): Promise<Note> {
  const note = await db.notes.get(id);
  if (note === undefined) {
    throw new Error(`Note ${id} does not exist.`);
  }
  return note;
}

export function createNote(campaignId: string, about: NoteAbout, title: string, text: string): Promise<Note> {
  return db.transaction('rw', [db.notes, ...SUBJECT_TABLES], async () => {
    await checkSubject(campaignId, about);
    const note = storable(newNote({ id: newId(), campaignId, about, title, text, now: Date.now() }));
    await db.notes.add(note);
    return note;
  });
}

// Saving a note without changes leaves it as it was, so it doesn't show as edited.
export async function updateNoteFields(id: string, fields: NoteFields): Promise<void> {
  await db.transaction('rw', [db.notes, ...SUBJECT_TABLES], async () => {
    const note = await getNote(id);
    const changes = noteChanges(note, fields);
    if (changes.length === 0) {
      return;
    }
    if (changes.some((change) => change.field === 'about')) {
      await checkSubject(note.campaignId, fields.about);
    }
    const now = Date.now();
    await db.notes.put(storable(changes.reduce((current, change) => applyNoteChange(current, change, now), note)));
  });
}

export async function deleteNote(id: string): Promise<void> {
  await db.notes.delete(id);
}

export async function deleteNotesAbout(kind: NoteSubjectKind, ids: readonly string[]): Promise<void> {
  await db.notes
    .where('[about.kind+about.id]')
    .anyOf(ids.map((id) => [kind, id]))
    .delete();
}

function campaignNotes(campaignId: string, limit?: number): Promise<Note[]> {
  const newest = ofCampaign(db.notes, campaignId).reverse();
  return (limit === undefined ? newest : newest.limit(limit)).toArray();
}

export function watchCampaignNotes(campaignId: string, limit?: number): Subscribable<readonly Note[]> {
  return live(() => campaignNotes(campaignId, limit));
}

export interface CampaignNotes {
  campaign: Campaign;
  notes: readonly Note[];
}

export function watchNotesPage(campaignId: string): Subscribable<CampaignNotes | undefined> {
  return live(() =>
    db.transaction('r', db.campaigns, db.notes, async () => {
      const campaign = await db.campaigns.get(campaignId);
      return campaign === undefined ? undefined : { campaign, notes: await campaignNotes(campaignId) };
    }),
  );
}

export async function loadNotesAbout(campaignId: string, about: NoteAbout): Promise<Note[]> {
  const notes =
    'id' in about
      ? await db.notes.where('[about.kind+about.id]').equals([about.kind, about.id]).toArray()
      : await ofCampaign(db.notes, campaignId).toArray();
  return notes.filter((note) => note.campaignId === campaignId && isAbout(note, about)).sort(newestFirst);
}

export function watchNotesAbout(campaignId: string, about: NoteAbout): Subscribable<readonly Note[]> {
  return live(() => loadNotesAbout(campaignId, about));
}

export function watchNoteSubjects(campaignId: string): Subscribable<NoteSubjectRecords> {
  return live(() =>
    db.transaction('r', db.characters, db.places, db.partyMembers, db.items, async () => {
      const [characters, places, partyMembers, items] = await Promise.all([
        ofCampaign(db.characters, campaignId).toArray(),
        ofCampaign(db.places, campaignId).toArray(),
        ofCampaign(db.partyMembers, campaignId).toArray(),
        db.items.where('campaignId').equals(campaignId).toArray(),
      ]);
      return { characters, places, partyMembers, items: items.sort(oldestFirst) };
    }),
  );
}
