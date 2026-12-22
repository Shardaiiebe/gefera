import { describe, expect, it } from 'vitest';
import { clearStrayAttunement, mergeDrafts, mergePacks, mergeRecords, repairHolders } from './backupMerge';
import { newDraft, type Draft } from './draft';
import type { Holder, Item } from './inventory';
import { homebrewItem, testHomebrewPack, testPack } from './testPacks';

const record = (id: string, updatedAt: number, tag = 'x') => ({ id, updatedAt, tag });

describe('mergeRecords', () => {
  it('adds records the device does not have', () => {
    expect(mergeRecords([record('a', 1)], [record('b', 1)])).toEqual({
      toWrite: [record('b', 1)],
      counts: { added: 1, updated: 0 },
    });
  });

  it('takes the backup record when it is newer', () => {
    expect(mergeRecords([record('a', 1, 'device')], [record('a', 2, 'backup')])).toEqual({
      toWrite: [record('a', 2, 'backup')],
      counts: { added: 0, updated: 1 },
    });
  });

  it('keeps the device record when the backup is older', () => {
    expect(mergeRecords([record('a', 5)], [record('a', 2)])).toEqual({ toWrite: [], counts: { added: 0, updated: 0 } });
  });

  it('keeps the device record on a tie', () => {
    expect(mergeRecords([record('a', 3, 'device')], [record('a', 3, 'backup')]).toWrite).toEqual([]);
  });

  it('counts a mix of cases', () => {
    const device = [record('a', 1), record('b', 9), record('c', 1)];
    const result = mergeRecords(device, [record('a', 2), record('b', 1), record('d', 1)]);
    expect(result.counts).toEqual({ added: 1, updated: 1 });
    expect(result.toWrite.map((r) => r.id)).toEqual(['a', 'd']);
  });
});

describe('mergePacks', () => {
  const installed = (id: string, version: number) => ({ id, version });

  it('adds a pack the device does not have', () => {
    expect(mergePacks([installed('a', 1)], [testPack('b', 1)])).toEqual({
      toWrite: [testPack('b', 1)],
      counts: { added: 1, updated: 0 },
    });
  });

  it('replaces the device copy with a higher version', () => {
    expect(mergePacks([installed('a', 1)], [testPack('a', 2)])).toEqual({
      toWrite: [testPack('a', 2)],
      counts: { added: 0, updated: 1 },
    });
  });

  it('keeps the device copy of an equal or lower version', () => {
    expect(mergePacks([installed('a', 2), installed('b', 5)], [testPack('a', 2), testPack('b', 4)])).toEqual({
      toWrite: [],
      counts: { added: 0, updated: 0 },
    });
  });
});

describe('mergeRecords on homebrew', () => {
  it('takes the newer entry by updatedAt and adds new ones', () => {
    const device = [homebrewItem('lantern', 5), homebrewItem('compass', 5)];
    const incoming = [homebrewItem('lantern', 9, { rarity: 'rare' }), homebrewItem('compass', 5), homebrewItem('rope', 1)];
    expect(mergeRecords(device, incoming)).toEqual({
      toWrite: [homebrewItem('lantern', 9, { rarity: 'rare' }), homebrewItem('rope', 1)],
      counts: { added: 1, updated: 1 },
    });
  });
});

describe('mergeRecords on homebrew packs', () => {
  it('takes the newer pack by updatedAt, the last rename winning, and adds new ones', () => {
    const device = [testHomebrewPack('homebrew', 'Homebrew', 5), testHomebrewPack('homebrew-a', 'Mine', 5)];
    const incoming = [
      testHomebrewPack('homebrew', 'Old brew', 9),
      testHomebrewPack('homebrew-a', 'Older', 3),
      testHomebrewPack('homebrew-b', 'Ours', 1),
    ];
    expect(mergeRecords(device, incoming)).toEqual({
      toWrite: [testHomebrewPack('homebrew', 'Old brew', 9), testHomebrewPack('homebrew-b', 'Ours', 1)],
      counts: { added: 1, updated: 1 },
    });
  });
});

describe('mergeDrafts', () => {
  const draft = (id: string, updatedAt: number, name = id): Draft => ({
    ...newDraft({ id, campaignId: 'c1', now: 1 }),
    name,
    updatedAt,
  });

  it('skips a backup draft the device already has as a character', () => {
    expect(mergeDrafts([], [draft('a', 5), draft('b', 5)], new Set(['a']))).toEqual({
      toWrite: [draft('b', 5)],
      counts: { added: 1, updated: 0 },
      toDelete: [],
    });
  });

  it('deletes a device draft the backup has as a character', () => {
    expect(mergeDrafts([draft('a', 9), draft('b', 1)], [], new Set(['a']))).toEqual({
      toWrite: [],
      counts: { added: 0, updated: 0 },
      toDelete: ['a'],
    });
  });

  it('keeps the newer of two drafts', () => {
    const result = mergeDrafts(
      [draft('a', 1, 'device a'), draft('b', 9, 'device b')],
      [draft('a', 2, 'backup a'), draft('b', 3, 'backup b')],
      new Set(),
    );
    expect(result).toEqual({ toWrite: [draft('a', 2, 'backup a')], counts: { added: 0, updated: 1 }, toDelete: [] });
  });
});

const item = (id: string, holder: Holder, patch: Partial<Item> = {}): Item => ({
  id,
  campaignId: 'c1',
  holder,
  name: id,
  quantity: 1,
  weightHundredths: 0,
  value: { amount: 0, coin: 'gp' },
  notes: '',
  needsAttunement: false,
  attuned: false,
  equipped: false,
  gear: null,
  chargesUsed: 0,
  usesKept: {},
  madeFor: [],
  isContainer: false,
  contentsWeightless: false,
  libraryRef: null,
  createdAt: 1,
  updatedAt: 1,
  ...patch,
});
const onHero: Holder = { kind: 'character', id: 'h1' };
const atInn: Holder = { kind: 'place', id: 'inn' };
const inside = (id: string): Holder => ({ kind: 'container', id });
const mapOf = (items: readonly Item[]) => new Map(items.map((entry) => [entry.id, entry]));

describe('repairHolders', () => {
  it('returns nothing for a valid set', () => {
    const items = [item('box', onHero, { isContainer: true }), item('rope', inside('box'))];
    expect(repairHolders(mapOf(items), mapOf(items), 9)).toEqual([]);
  });

  it('lifts an item out of something that is no longer a container', () => {
    const box = item('box', atInn, { isContainer: true });
    const rope = item('rope', inside('box'));
    const backupBox = item('box', atInn, { updatedAt: 5 });
    expect(repairHolders(mapOf([backupBox, rope]), mapOf([box, rope]), 9)).toEqual([
      { ...rope, holder: atInn, updatedAt: 9 },
    ]);
  });

  it('lifts a container out of a container to the root and keeps its contents in it', () => {
    const chest = item('chest', atInn, { isContainer: true });
    const coin = item('coin', inside('bag'));
    const deviceBag = item('bag', onHero, { isContainer: true });
    const backupBag = item('bag', inside('chest'), { isContainer: true, updatedAt: 5 });
    expect(repairHolders(mapOf([chest, backupBag, coin]), mapOf([chest, deviceBag, coin]), 9)).toEqual([
      { ...backupBag, holder: atInn, updatedAt: 9 },
    ]);
  });

  it('lifts an item to the first valid container up the chain', () => {
    const chest = item('chest', atInn, { isContainer: true });
    const pouch = item('pouch', inside('chest'));
    const coin = item('coin', inside('pouch'));
    expect(repairHolders(mapOf([chest, pouch, coin]), new Map(), 9)).toEqual([
      { ...coin, holder: inside('chest'), updatedAt: 9 },
    ]);
  });

  it('gives a backup member of a cycle its device holder back', () => {
    const deviceA = item('a', atInn, { isContainer: true });
    const b = item('b', inside('a'));
    const backupA = item('a', inside('b'), { updatedAt: 5 });
    expect(repairHolders(mapOf([backupA, b]), mapOf([deviceA, b]), 9)).toEqual([
      { ...backupA, holder: atInn, updatedAt: 9 },
      { ...b, holder: atInn, updatedAt: 9 },
    ]);
  });

  it('throws when a cycle has no device holder to fall back to', () => {
    const items = [item('a', inside('b')), item('b', inside('a'))];
    expect(() => repairHolders(mapOf(items), mapOf(items), 9)).toThrow('Cannot repair');
  });
});

describe('clearStrayAttunement', () => {
  const ring = (id: string, holder: Holder) => item(id, holder, { needsAttunement: true, attuned: true });

  it('keeps attunement on items carried by a character, loose or in a container', () => {
    const items = [item('bag', onHero, { isContainer: true }), ring('worn', onHero), ring('packed', inside('bag'))];
    expect(clearStrayAttunement(mapOf(items), 9)).toEqual([]);
  });

  it('clears attunement on items at a place, loose or in a container', () => {
    const bag = item('bag', atInn, { isContainer: true });
    const loose = ring('loose', atInn);
    const packed = ring('packed', inside('bag'));
    expect(clearStrayAttunement(mapOf([bag, loose, packed]), 9)).toEqual([
      { ...loose, attuned: false, updatedAt: 9 },
      { ...packed, attuned: false, updatedAt: 9 },
    ]);
  });

  it('leaves items that are not attuned alone', () => {
    const items = [item('rope', atInn), item('amulet', atInn, { needsAttunement: true })];
    expect(clearStrayAttunement(mapOf(items), 9)).toEqual([]);
  });
});
