import { describe, expect, it } from 'vitest';
import { materialize } from '@/rules/materialize';
import { mistvaleElfEntries, ref, testLibrary, veylan, veylanItems } from '@/rules/testLibrary';
import { applyChange } from './applyChange';
import { isStorableCharacter, isStorableDraft, isStorableItem, parseBackup, serializeBackup, type BackupData } from './backup';
import { newCampaign, type Campaign } from './campaign';
import { BUILD_LIMITS, CHARACTER_LIMITS, emptyDetails, type Character } from './character';
import { emptyDraftBuild, newDraft } from './draft';
import { parseName } from './name';
import { entryIdPrefix, HOMEBREW_PACK_ID, type HomebrewEntry } from './pack';
import { testHomebrewPack } from './testPacks';

const library = testLibrary();
const items = veylanItems(library);
const campaign: Campaign = { ...newCampaign({ id: 'k1', name: name('Campaign'), now: 1, installedPackIds: [] }), levelling: 'xp' };
const character = materialize({ ...veylan(), xp: 2700, details: { ...emptyDetails(), alignment: 'Chaotic good' }, spellSets: [{ id: 'set', name: 'Day', spellIds: [] }] }, library, items);
const levelled = applyChange(
  character,
  {
    field: 'levelUp',
    value: { class: character.build?.classes[0]?.class ?? { packId: 'x', entryId: 'x' }, subclass: null, hitPoints: { kind: 'average' }, improvement: null, picks: {}, spellsKnown: { added: [], swapped: null, cantripSwapped: null } },
    at: 5,
  },
  { library, items },
);
const draft = { ...newDraft({ id: 'd1', campaignId: 'k1', now: 2 }), build: emptyDraftBuild() };

function name(input: string) {
  const result = parseName(input);
  if (!result.ok) {
    throw new Error(input);
  }
  return result.name;
}

const data: BackupData = {
  campaigns: [campaign],
  characters: [levelled],
  drafts: [draft],
  items,
  places: [],
  partyMembers: [],
  notes: [],
  allies: [],
  companions: [],
  packs: [],
  homebrewPacks: [],
  homebrew: [],
};

type Json = Record<string, unknown>;

function withCharacter(change: (entry: Character) => Json) {
  const file = JSON.parse(serializeBackup(data, 10)) as Json;
  return parseBackup(JSON.stringify({ ...file, characters: [change(levelled)] }));
}

describe('a version 9 backup with automated characters', () => {
  it('round-trips an automated character with its snapshot, an automated draft, equipped gear and an XP campaign', () => {
    expect(levelled.lastLevelUp).not.toBeNull();
    expect(isStorableCharacter(levelled)).toBe(true);
    expect(isStorableDraft(draft)).toBe(true);
    expect(items.every(isStorableItem)).toBe(true);
    expect(parseBackup(serializeBackup(data, 10))).toEqual({
      ok: true,
      backup: { format: 'gefera-backup', version: 9, exportedAt: 10, ...data },
    });
  });

  it.each<[string, (entry: Character) => Json]>([
    ['levels out of order', (entry) => ({ ...entry, build: { ...entry.build, classes: entry.build?.classes.map((cls) => ({ ...cls, levels: cls.levels.map((level) => ({ ...level, characterLevel: 1 })) })) } })],
    ['a snapshot of another character', (entry) => ({ ...entry, lastLevelUp: { ...entry.lastLevelUp, before: { ...entry.lastLevelUp?.before, id: 'other' } } })],
    ['a nested snapshot', (entry) => ({ ...entry, lastLevelUp: { ...entry.lastLevelUp, before: { ...entry.lastLevelUp?.before, lastLevelUp: null } } })],
    ['XP over the limit', (entry) => ({ ...entry, xp: CHARACTER_LIMITS.xp.max + 1 })],
    ['an unknown override', (entry) => ({ ...entry, overrides: { ...entry.overrides, luck: 3 } })],
    ['too many resource overrides', (entry) => ({ ...entry, overrides: { ...entry.overrides, resources: Object.fromEntries(Array.from({ length: BUILD_LIMITS.keysMax + 1 }, (_, index) => [`r${String(index)}`, 1])) } })],
    ['a detail that is too long', (entry) => ({ ...entry, details: { ...entry.details, alignment: 'a'.repeat(CHARACTER_LIMITS.detailMaxLength + 1) } })],
    ['too many spell sets', (entry) => ({ ...entry, spellSets: Array.from({ length: CHARACTER_LIMITS.spellSetsMax + 1 }, (_, index) => ({ id: String(index), name: 'Set', spellIds: [] })) })],
    ['a spell without a source field', (entry) => ({ ...entry, spells: entry.spells.map((spell) => Object.fromEntries(Object.entries(spell).filter(([key]) => key !== 'source'))) })],
    ['a build without classes', (entry) => ({ ...entry, build: { ...entry.build, classes: [] } })],
  ])('rejects %s', (_label, change) => {
    expect(withCharacter(change)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('round-trips a character whose subrace sits under a subrace, with that subrace as homebrew', () => {
    const [mistvale] = mistvaleElfEntries();
    if (mistvale?.type !== 'subrace' || levelled.build === null) {
      throw new Error('The Mistvale Elf is a subrace and Veylan has a build.');
    }
    const id = `${entryIdPrefix(HOMEBREW_PACK_ID, 'subrace')}mistvale-elf`;
    const homebrew: HomebrewEntry = { id, packId: HOMEBREW_PACK_ID, type: 'subrace', entry: { ...mistvale.entry, id }, createdAt: 1, updatedAt: 1 };
    const race = { race: ref('race', 'elf'), subrace: { packId: HOMEBREW_PACK_ID, entryId: id }, label: null };
    const chained = { ...data, characters: [{ ...levelled, build: { ...levelled.build, race } }], homebrewPacks: [testHomebrewPack()], homebrew: [homebrew] };
    expect(parseBackup(serializeBackup(chained, 10))).toEqual({ ok: true, backup: { format: 'gefera-backup', version: 9, exportedAt: 10, ...chained } });
  });

  it('rejects an equipped item that is not held by a character and a campaign with an unknown levelling', () => {
    const file = JSON.parse(serializeBackup(data, 10)) as Json;
    const [first, ...rest] = file.items as Json[];
    const dropped = { ...file, items: [{ ...first, holder: { kind: 'place', id: 'p1' } }, ...rest], places: [{ id: 'p1', campaignId: 'k1', name: 'Inn', coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }, createdAt: 1, updatedAt: 1 }] };
    expect(parseBackup(JSON.stringify(dropped))).toEqual({ ok: false, reason: 'invalid' });
    expect(parseBackup(JSON.stringify({ ...file, campaigns: [{ ...campaign, levelling: 'sessions' }] }))).toEqual({ ok: false, reason: 'invalid' });
  });

  it('reads a draft written before the equip step with no ticks, and keeps the ticks a draft has', () => {
    const file = JSON.parse(serializeBackup(data, 10)) as Json;
    const withBuild = (build: Json) => parseBackup(JSON.stringify({ ...file, drafts: [{ ...draft, build }] }));
    const before = Object.fromEntries(Object.entries(draft.build).filter(([key]) => key !== 'equipAtStart'));
    const read = withBuild(before);
    expect(read.ok && read.backup.drafts[0]?.build?.equipAtStart).toEqual({});
    const ticked = withBuild({ ...draft.build, equipAtStart: { 'class:fixed.0.0': false } });
    expect(ticked.ok && ticked.backup.drafts[0]?.build?.equipAtStart).toEqual({ 'class:fixed.0.0': false });
    expect(withBuild({ ...draft.build, equipAtStart: { 'class:fixed.0.0': 'yes' } })).toEqual({ ok: false, reason: 'invalid' });
  });
});
