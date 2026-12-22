import { describe, expect, it } from 'vitest';
import { BACKUP_FORMAT, BACKUP_VERSION } from './backup';
import { newCharacter, type Character } from './character';
import { CHARACTER_FILE_FORMAT, parseCharacterFile, serializeCharacterFile, type CharacterFileData } from './characterFile';
import { COMPANION_LIMITS, type Companion } from './companion';
import { newItem, type Holder, type Item } from './inventory';
import { parseName } from './name';
import { newNote, type Note, type NoteAbout } from './note';
import { PACK_FORMAT, PACK_FORMAT_VERSION, PACK_LIMITS, SRD_PACK_ID } from './pack';
import { testCompanions } from './testCharacterFile';
import { homebrewItem, testCreature, testHomebrewPack } from './testPacks';

const CAMPAIGN = 'c0a80000-0000-4000-8000-000000000001';
const HERO = 'c0a80000-0000-4000-8000-000000000002';
const BACKPACK = 'c0a80000-0000-4000-8000-000000000003';
const ROPE = 'c0a80000-0000-4000-8000-000000000004';
const NOTE = 'c0a80000-0000-4000-8000-000000000005';
const OTHER = 'c0a80000-0000-4000-8000-000000000006';

function name(input: string) {
  const result = parseName(input);
  if (!result.ok) {
    throw new Error(input);
  }
  return result.name;
}

function item(id: string, holder: Holder, isContainer = false): Item {
  return newItem({
    id,
    campaignId: CAMPAIGN,
    holder,
    fields: {
      name: name(isContainer ? 'Backpack' : 'Rope'),
      quantity: 1,
      weightHundredths: 500,
      value: { amount: 2, coin: 'gp' },
      notes: '',
      needsAttunement: false,
      isContainer,
      contentsWeightless: false,
    },
    libraryRef: null,
    now: 2,
  });
}

function note(about: NoteAbout, id = NOTE): Note {
  return newNote({ id, campaignId: CAMPAIGN, about, title: '', text: 'Bought in Brindlecombe.', now: 3 });
}

const hero: Character = newCharacter({ id: HERO, campaignId: CAMPAIGN, name: name('Veylan'), now: 1 });
const lantern = homebrewItem('lantern', 1, {}, 'homebrew-ember');

function data(patch: Partial<CharacterFileData> = {}): CharacterFileData {
  return {
    character: hero,
    items: [item(BACKPACK, { kind: 'character', id: HERO }, true), item(ROPE, { kind: 'container', id: BACKPACK })],
    notes: [note({ kind: 'item', id: ROPE })],
    companions: testCompanions(),
    homebrewPacks: [testHomebrewPack('homebrew-ember', 'Ember Brew')],
    homebrew: [lantern],
    packs: [{ id: SRD_PACK_ID, name: 'SRD 5.1', version: 3 }],
    rules: [{ id: `${SRD_PACK_ID}:rule:feats`, name: 'Feats' }],
    ...patch,
  };
}

function parsed(patch: Partial<CharacterFileData> = {}) {
  return parseCharacterFile(serializeCharacterFile(data(patch), 9));
}

const [shadow, wolf] = testCompanions();
if (shadow === undefined || wolf === undefined) {
  throw new Error('The test file has two companions.');
}

const wolves = (count: number): Companion[] =>
  Array.from({ length: count }, (_, index) => ({
    ...wolf,
    id: `c0a80000-0000-4000-8000-${String(100 + index).padStart(12, '0')}`,
  }));

// The file as a build before companions wrote it.
function versionOne(patch: Partial<CharacterFileData> = {}): Record<string, unknown> {
  const file = JSON.parse(serializeCharacterFile(data(patch), 9)) as Record<string, unknown>;
  return { ...Object.fromEntries(Object.entries(file).filter(([key]) => key !== 'companions')), version: 1 };
}

describe('character file', () => {
  it('holds backup version 8 and 9 records and pack format 4 homebrew', () => {
    // Version 8 added companions and gave a character's form pool a default, so older version 1 files still read. Files
    // written now carry the pool, which only builds from backup version 8 on read. Version 9 only changed campaigns.
    expect(BACKUP_VERSION, 'A backup version bump needs character file version 3 with the backup record upgraders.').toBe(9);
    // Format 4 only added creatures and kinds, so format 3 homebrew rows still parse as they are.
    expect(PACK_FORMAT_VERSION, 'A pack format bump with entry upgraders needs character file version 3.').toBe(4);
  });

  it('reads back what it wrote, companions included', () => {
    const result = parsed();
    expect(result).toEqual({ ok: true, file: { format: CHARACTER_FILE_FORMAT, version: 2, exportedAt: 9, ...data() } });
    expect(result.ok && result.file.companions).toEqual([shadow, wolf]);
  });

  it('reads a version 1 file as one without companions', () => {
    expect(parseCharacterFile(JSON.stringify(versionOne()))).toEqual({
      ok: true,
      file: { format: CHARACTER_FILE_FORMAT, version: 2, exportedAt: 9, ...data({ companions: [] }) },
    });
  });

  it('refuses a version 1 file that holds companions, or a broken one', () => {
    expect(parseCharacterFile(JSON.stringify({ ...versionOne(), companions: [] }))).toEqual({ ok: false, reason: 'invalid' });
    expect(parseCharacterFile(JSON.stringify(versionOne({ packs: [] })))).toEqual({ ok: false, reason: 'invalid' });
  });

  it('reads a character written before the form pool as in no form, and keeps a form pool', () => {
    const file = JSON.parse(serializeCharacterFile(data(), 9)) as { character: Record<string, unknown> };
    const { formHitPoints, ...before } = file.character;
    expect(formHitPoints).toBeNull();
    expect(parseCharacterFile(JSON.stringify({ ...file, character: before }))).toEqual({
      ok: true,
      file: { format: CHARACTER_FILE_FORMAT, version: 2, exportedAt: 9, ...data() },
    });
    const inForm = { character: { ...hero, formHitPoints: { current: 19 } } };
    expect(parsed(inForm)).toEqual({ ok: true, file: { format: CHARACTER_FILE_FORMAT, version: 2, exportedAt: 9, ...data(inForm) } });
  });

  it('takes homebrew creatures', () => {
    const shadow = testCreature('homebrew-ember', 'shadow');
    const homebrew = [lantern, { id: shadow.id, packId: 'homebrew-ember', type: 'creature' as const, entry: shadow, createdAt: 1, updatedAt: 2 }];
    expect(parsed({ homebrew })).toEqual({ ok: true, file: { format: CHARACTER_FILE_FORMAT, version: 2, exportedAt: 9, ...data({ homebrew }) } });
  });

  it('takes an archived character with the items it and its containers hold', () => {
    const archived = { character: { ...hero, archived: true } };
    expect(parsed(archived)).toEqual({ ok: true, file: { format: CHARACTER_FILE_FORMAT, version: 2, exportedAt: 9, ...data(archived) } });
  });

  it('takes as many companions as a character may have', () => {
    const companions = wolves(COMPANION_LIMITS.perCharacter);
    expect(parsed({ companions })).toEqual({ ok: true, file: { format: CHARACTER_FILE_FORMAT, version: 2, exportedAt: 9, ...data({ companions }) } });
  });

  it('takes a character with nothing else', () => {
    expect(parsed({ items: [], notes: [], homebrewPacks: [], homebrew: [], packs: [], rules: [] }).ok).toBe(true);
  });

  it('names a backup or a pack', () => {
    expect(parseCharacterFile(JSON.stringify({ format: BACKUP_FORMAT, version: 7 }))).toEqual({ ok: false, reason: 'backup' });
    expect(parseCharacterFile(JSON.stringify({ format: PACK_FORMAT, formatVersion: 3 }))).toEqual({ ok: false, reason: 'pack' });
  });

  it('refuses a newer version', () => {
    const newer = { ...(JSON.parse(serializeCharacterFile(data(), 9)) as object), version: 3 };
    expect(parseCharacterFile(JSON.stringify(newer))).toEqual({ ok: false, reason: 'newer-version' });
  });

  it('refuses a file over the size limit before reading it', () => {
    expect(parseCharacterFile(' '.repeat(PACK_LIMITS.fileMaxBytes + 1))).toEqual({ ok: false, reason: 'too-large' });
  });

  it.each([
    ['not JSON', '{'],
    ['not an object', '[]'],
    ['another format', JSON.stringify({ format: 'other', version: 1 })],
    ['no version', JSON.stringify({ format: CHARACTER_FILE_FORMAT })],
    ['version 0', JSON.stringify({ ...(JSON.parse(serializeCharacterFile(data(), 9)) as object), version: 0 })],
  ])('refuses %s', (_, input) => {
    expect(parseCharacterFile(input)).toEqual({ ok: false, reason: 'invalid' });
  });

  it.each<[string, Partial<CharacterFileData>]>([
    ['an id that is not a UUID', { character: { ...hero, id: 'veylan' }, items: [], notes: [] }],
    ['a shared id', { notes: [note({ kind: 'character', id: HERO }, ROPE)] }],
    ['a record from another campaign', { notes: [{ ...note({ kind: 'character', id: HERO }), campaignId: OTHER }] }],
    ['an item left at a place', { items: [item(ROPE, { kind: 'place', id: OTHER })], notes: [] }],
    ['an item of another character', { items: [item(ROPE, { kind: 'character', id: OTHER })], notes: [] }],
    [
      'a container in a container',
      {
        items: [item(BACKPACK, { kind: 'character', id: HERO }, true), item(ROPE, { kind: 'container', id: BACKPACK }, true)],
        notes: [],
      },
    ],
    ['a note about the campaign', { notes: [note({ kind: 'campaign' })] }],
    ['a note about a session', { notes: [note({ kind: 'session', date: '2026-12-12' })] }],
    ['a note about a place', { notes: [note({ kind: 'place', id: OTHER })] }],
    ['a note about an item it does not hold', { notes: [note({ kind: 'item', id: OTHER })] }],
    ['homebrew without its pack', { homebrewPacks: [] }],
    ['a homebrew pack among the book packs', { packs: [...data().packs, { id: 'homebrew-ember', name: 'Ember Brew', version: 1 }] }],
    ['a pack named twice', { packs: [...data().packs, ...data().packs] }],
    ['a rule without its pack', { packs: [] }],
    ['a companion of another character', { companions: [{ ...wolf, characterId: OTHER }] }],
    ['a companion from another campaign', { companions: [{ ...wolf, campaignId: OTHER }] }],
    ['a companion sharing an id', { companions: [shadow, { ...wolf, id: ROPE }] }],
    ['a companion named twice', { companions: [shadow, shadow] }],
    ['a companion id that is not a UUID', { companions: [{ ...wolf, id: 'wolf' }] }],
    ['more companions than a character may have', { companions: wolves(COMPANION_LIMITS.perCharacter + 1) }],
    ['a companion that does not store', { companions: [{ ...wolf, hitPoints: { ...wolf.hitPoints, current: -1 } }] }],
    [
      'the level-up snapshot',
      { character: { ...hero, lastLevelUp: { before: { ...hero }, level: 2, at: 5 } } },
    ],
  ])('refuses %s', (_, patch) => {
    expect(parsed(patch)).toEqual({ ok: false, reason: 'invalid' });
  });
});
