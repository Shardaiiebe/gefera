import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NoteAbout } from '@/domain/note';
import { createCampaign } from './campaigns';
import { db } from './db';
import { createDraft } from './drafts';
import { createItem } from './items';
import {
  createNote,
  deleteNote,
  updateNoteFields,
  watchCampaignNotes,
  watchNotesAbout,
  watchNoteSubjects,
  watchNotesPage,
} from './notes';
import { createPartyMember } from './party';
import { createPlace } from './places';
import { createCharacter, readOnce, validName } from './testHelpers';

afterEach(async () => {
  vi.useRealTimers();
  await db.delete({ disableAutoOpen: false });
});

async function setUp() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(1_000);
  const campaign = await createCampaign(validName('Campaign'));
  const other = await createCampaign(validName('Other'));
  const hero = await createCharacter(campaign.id, validName('Veylan'));
  const inn = await createPlace(campaign.id, validName('Inn'));
  const member = await createPartyMember(campaign.id, {
    name: validName('Brom'),
    className: '',
    player: '',
    hitPoints: { current: null, max: null },
    armorClass: null,
  });
  const created = await createItem(
    { kind: 'character', id: hero.id },
    {
      name: validName('Rope'),
      quantity: 1,
      weightHundredths: 1_000,
      value: { amount: 1, coin: 'gp' },
      notes: '',
      needsAttunement: false,
      isContainer: false,
      contentsWeightless: false,
    },
  );
  if (!created.ok) {
    throw new Error('Could not create the item.');
  }
  return { campaign, other, hero, inn, member, item: created.item };
}

describe('createNote', () => {
  it('stores a note about each kind of subject', async () => {
    const { campaign, hero, inn, member, item } = await setUp();
    const abouts: NoteAbout[] = [
      { kind: 'campaign' },
      { kind: 'session', date: '2026-12-05' },
      { kind: 'place', id: inn.id },
      { kind: 'item', id: item.id },
      { kind: 'partyMember', id: member.id },
      { kind: 'character', id: hero.id },
    ];

    for (const about of abouts) {
      const note = await createNote(campaign.id, about, 'Title', 'Text');
      expect(note).toEqual({
        id: note.id,
        campaignId: campaign.id,
        title: 'Title',
        text: 'Text',
        about,
        createdAt: 1_000,
        updatedAt: 1_000,
      });
    }
    expect(await db.notes.count()).toBe(abouts.length);
  });

  it('rejects a subject that is missing or in another campaign', async () => {
    const { other, inn, campaign } = await setUp();
    const draft = await createDraft(campaign.id);

    await expect(createNote(other.id, { kind: 'place', id: inn.id }, '', 'Text')).rejects.toThrow('not in campaign');
    await expect(createNote(campaign.id, { kind: 'item', id: 'missing' }, '', 'Text')).rejects.toThrow(
      'not in campaign',
    );
    await expect(createNote(campaign.id, { kind: 'character', id: draft.id }, '', 'Text')).rejects.toThrow(
      'not in campaign',
    );
    await expect(createNote('missing', { kind: 'campaign' }, '', 'Text')).rejects.toThrow('not in campaign');
    expect(await db.notes.count()).toBe(0);
  });

  it('rejects a note the backup would not accept', async () => {
    const { campaign } = await setUp();

    await expect(createNote(campaign.id, { kind: 'campaign' }, '', '')).rejects.toThrow('Invalid note.');
    await expect(createNote(campaign.id, { kind: 'session', date: '2026-02-30' }, '', 'Text')).rejects.toThrow(
      'Invalid note.',
    );
    await expect(createNote(campaign.id, { kind: 'campaign' }, ' Title', 'Text')).rejects.toThrow('Invalid note.');
  });
});

describe('watchCampaignNotes', () => {
  it('lists the notes of a campaign newest first, up to a limit', async () => {
    const { campaign, other, inn } = await setUp();
    vi.setSystemTime(2_000);
    const first = await createNote(campaign.id, { kind: 'campaign' }, '', 'First');
    vi.setSystemTime(4_000);
    const third = await createNote(campaign.id, { kind: 'place', id: inn.id }, '', 'Third');
    vi.setSystemTime(3_000);
    const second = await createNote(campaign.id, { kind: 'session', date: '2026-12-05' }, '', 'Second');
    await createNote(other.id, { kind: 'campaign' }, '', 'Elsewhere');

    expect(await readOnce(watchCampaignNotes(campaign.id))).toEqual([third, second, first]);
    expect(await readOnce(watchCampaignNotes(campaign.id, 2))).toEqual([third, second]);
  });
});

describe('watchNotesAbout', () => {
  it('gives the notes about one subject, newest first', async () => {
    const { campaign, other, inn, member } = await setUp();
    vi.setSystemTime(2_000);
    const older = await createNote(campaign.id, { kind: 'place', id: inn.id }, '', 'Older');
    vi.setSystemTime(3_000);
    const newer = await createNote(campaign.id, { kind: 'place', id: inn.id }, '', 'Newer');
    const memberNote = await createNote(campaign.id, { kind: 'partyMember', id: member.id }, '', 'Member');
    const session = await createNote(campaign.id, { kind: 'session', date: '2026-12-05' }, '', 'Session');
    await createNote(campaign.id, { kind: 'session', date: '2026-12-06' }, '', 'Next session');
    const campaignNote = await createNote(campaign.id, { kind: 'campaign' }, '', 'Campaign');
    await createNote(other.id, { kind: 'campaign' }, '', 'Elsewhere');

    expect(await readOnce(watchNotesAbout(campaign.id, { kind: 'place', id: inn.id }))).toEqual([newer, older]);
    expect(await readOnce(watchNotesAbout(campaign.id, { kind: 'partyMember', id: member.id }))).toEqual([memberNote]);
    expect(await readOnce(watchNotesAbout(campaign.id, { kind: 'session', date: '2026-12-05' }))).toEqual([session]);
    expect(await readOnce(watchNotesAbout(campaign.id, { kind: 'campaign' }))).toEqual([campaignNote]);
  });
});

describe('updateNoteFields', () => {
  it('saves the title, text and subject together', async () => {
    const { campaign, inn } = await setUp();
    const note = await createNote(campaign.id, { kind: 'campaign' }, '', 'Text');
    vi.setSystemTime(5_000);

    await updateNoteFields(note.id, { title: 'Plot', text: 'More', about: { kind: 'place', id: inn.id } });

    expect(await db.notes.get(note.id)).toEqual({
      ...note,
      title: 'Plot',
      text: 'More',
      about: { kind: 'place', id: inn.id },
      updatedAt: 5_000,
    });
  });

  it('leaves a note without changes as it was', async () => {
    const { campaign } = await setUp();
    const note = await createNote(campaign.id, { kind: 'session', date: '2026-12-05' }, 'Title', 'Text');
    vi.setSystemTime(5_000);

    await updateNoteFields(note.id, { title: 'Title', text: 'Text', about: { kind: 'session', date: '2026-12-05' } });

    expect(await db.notes.get(note.id)).toEqual(note);
  });

  it('saves nothing when one part is refused', async () => {
    const { campaign, other } = await setUp();
    const elsewhere = await createPlace(other.id, validName('Elsewhere'));
    const note = await createNote(campaign.id, { kind: 'campaign' }, '', 'Text');

    await expect(
      updateNoteFields(note.id, { title: 'New', text: 'Text', about: { kind: 'place', id: elsewhere.id } }),
    ).rejects.toThrow('not in campaign');
    await expect(updateNoteFields(note.id, { title: 'New', text: '', about: { kind: 'campaign' } })).rejects.toThrow(
      'Invalid note.',
    );
    await expect(updateNoteFields('missing', { title: 'x', text: 'Text', about: { kind: 'campaign' } })).rejects.toThrow(
      'Note missing does not exist.',
    );
    expect(await db.notes.get(note.id)).toEqual(note);
  });
});

describe('deleteNote', () => {
  it('deletes the note', async () => {
    const { campaign } = await setUp();
    const note = await createNote(campaign.id, { kind: 'campaign' }, '', 'Text');

    await deleteNote(note.id);

    expect(await db.notes.count()).toBe(0);
  });
});

describe('watchNotesPage', () => {
  it('gives the campaign with all its notes, newest first', async () => {
    const { campaign } = await setUp();
    vi.setSystemTime(2_000);
    const first = await createNote(campaign.id, { kind: 'campaign' }, '', 'First');
    vi.setSystemTime(3_000);
    const second = await createNote(campaign.id, { kind: 'campaign' }, '', 'Second');

    expect(await readOnce(watchNotesPage(campaign.id))).toEqual({ campaign, notes: [second, first] });
    expect(await readOnce(watchNotesPage('missing'))).toBeUndefined();
  });
});

describe('watchNoteSubjects', () => {
  it('gives what notes in a campaign can be about', async () => {
    const { campaign, other, hero, inn, member, item } = await setUp();
    await createPlace(other.id, validName('Elsewhere'));

    expect(await readOnce(watchNoteSubjects(campaign.id))).toEqual({
      characters: [hero],
      places: [inn],
      partyMembers: [member],
      items: [item],
    });
  });
});
