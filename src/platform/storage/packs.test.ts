import { afterEach, describe, expect, it, vi } from 'vitest';
import { libraryEntriesOf, packHeaderOf, type HomebrewEntry, type PackFile } from '@/domain/pack';
import { homebrewItem, testHomebrewPack, testPack } from '@/domain/testPacks';
import { createCampaign, setCampaignPack } from './campaigns';
import { db } from './db';
import {
  copyHomebrewEntry,
  createHomebrewPack,
  deleteHomebrewEntry,
  deleteHomebrewPack,
  entriesOf,
  getEntry,
  installPack,
  loadCampaignLibrary,
  loadLibrary,
  loadCorePacks,
  readInstalledPacks,
  readPackFiles,
  removePack,
  renameHomebrewPack,
  saveHomebrewEntry,
  setCorePackSource,
  watchHomebrewPacks,
  watchPacks,
} from './packs';
import { readOnce, validName } from './testHelpers';

afterEach(async () => {
  vi.useRealTimers();
  setCorePackSource(null);
  await db.delete({ disableAutoOpen: false });
});

const ids = (entries: readonly { id: string }[]) => entries.map((entry) => entry.id).sort();

const OURS = 'homebrew-ours';
const ROPE = homebrewItem('rope', 1, { name: 'Rope' }, OURS);

async function copyOf(entryId: string, targetPackId: string): Promise<HomebrewEntry> {
  const result = await copyHomebrewEntry(entryId, targetPackId);
  if (!result.ok) {
    throw new Error(`The copy was refused: ${result.reason}.`);
  }
  return result.copy;
}

async function seedHomebrew(): Promise<void> {
  await db.homebrewPacks.bulkPut([testHomebrewPack(), testHomebrewPack(OURS, 'Our Brew')]);
  await db.homebrewEntries.bulkPut([homebrewItem('lantern', 1), ROPE]);
}

describe('installPack', () => {
  it('stores the header with its entry count and import time, and every entry', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(4_000);

    expect(await installPack(testPack('test-book', 2), null)).toEqual({ ok: true });

    expect(await readOnce(watchPacks())).toEqual([
      { ...packHeaderOf(testPack('test-book', 2)), entryCount: 14, importedAt: 4_000 },
    ]);
    expect(ids(await db.packEntries.toArray())).toEqual(ids(libraryEntriesOf(testPack('test-book'))));
    expect(await readPackFiles()).toEqual([testPack('test-book', 2)]);
  });

  it('replaces an installed pack with its new entries only', async () => {
    await installPack(testPack('test-book', 1), null);
    const next: PackFile = { ...testPack('test-book', 2), name: 'Test Book 2' };
    next.entries.spells = [];

    expect(await installPack(next, 1)).toEqual({ ok: true });

    expect(await db.packs.get('test-book')).toMatchObject({ version: 2, name: 'Test Book 2', entryCount: 13 });
    expect(await getEntry('test-book:spell:fireball')).toBeUndefined();
    expect(await db.packEntries.count()).toBe(13);
  });

  it('refuses a new pack when that pack was installed meanwhile, and keeps the stored one', async () => {
    await installPack(testPack('test-book', 2), null);
    const next: PackFile = { ...testPack('test-book', 3), name: 'Test Book 3' };

    expect(await installPack(next, null)).toEqual({ ok: false, installedVersion: 2 });
    expect(await db.packs.get('test-book')).toMatchObject({ version: 2, name: 'Test pack' });
  });

  it('refuses a replacement when the stored version changed meanwhile', async () => {
    await installPack(testPack('test-book', 3), null);

    expect(await installPack(testPack('test-book', 4), 2)).toEqual({ ok: false, installedVersion: 3 });
    expect(await db.packs.get('test-book')).toMatchObject({ version: 3 });
  });

  it('refuses a replacement when the pack was removed meanwhile, and leaves it removed', async () => {
    expect(await installPack(testPack('test-book', 2), 1)).toEqual({ ok: false, installedVersion: null });
    expect(await db.packs.count()).toBe(0);
    expect(await db.packEntries.count()).toBe(0);
  });

  it.each(['srd-5.1', 'homebrew', 'homebrew-ours'])('refuses the reserved pack id %s', async (id) => {
    await expect(installPack(testPack(id), null)).rejects.toThrow('reserved');
    expect(await db.packs.count()).toBe(0);
  });

  it('installs the PHB like any other pack', async () => {
    expect(await installPack(testPack('phb-2014'), null)).toEqual({ ok: true });
    expect(await db.packEntries.where('packId').equals('phb-2014').count()).toBe(14);
  });
});

describe('readInstalledPacks', () => {
  it('gives the stored headers as they are now', async () => {
    await installPack(testPack('one', 2), null);
    await installPack(testPack('two'), null);
    await removePack('two');

    const installed = await readInstalledPacks();

    expect(installed.map(({ id, version }) => ({ id, version }))).toEqual([{ id: 'one', version: 2 }]);
  });
});

describe('removePack', () => {
  it('removes the pack and its entries and keeps other packs', async () => {
    await installPack(testPack('one'), null);
    await installPack(testPack('two'), null);

    await removePack('one');

    expect((await db.packs.toArray()).map((pack) => pack.id)).toEqual(['two']);
    expect(await db.packEntries.where('packId').equals('one').count()).toBe(0);
    expect(await db.packEntries.where('packId').equals('two').count()).toBe(14);
  });
});

const coreSource = (id: string) => Promise.resolve(testPack(id));

const CORE_ENTRIES = libraryEntriesOf(testPack('srd-5.1'));

describe('entriesOf', () => {
  it('gives the core pack, the enabled packs and homebrew packs, and skips packs that are off or missing', async () => {
    setCorePackSource(coreSource);
    await installPack(testPack('on'), null);
    await installPack(testPack('off'), null);
    await installPack(testPack('phb-2014'), null);
    await seedHomebrew();

    const entries = await entriesOf(['on', 'phb-2014', 'not-installed', 'homebrew', 'homebrew-gone']);

    expect(ids(entries)).toEqual(
      ids([...CORE_ENTRIES, ...libraryEntriesOf(testPack('on')), ...libraryEntriesOf(testPack('phb-2014')), homebrewItem('lantern', 1)]),
    );
    expect(entries.find((entry) => entry.id === 'phb-2014:spell:fireball')?.packId).toBe('phb-2014');
    expect(ids(await entriesOf(['on']))).not.toContain('phb-2014:spell:fireball');
  });

  it('gives the core packs with no pack on, and no core entries without a source', async () => {
    await seedHomebrew();

    expect(await entriesOf([])).toEqual([]);
    expect(ids(await entriesOf([OURS]))).toEqual(['homebrew-ours:magic-item:rope']);
    setCorePackSource(coreSource);
    expect(ids(await entriesOf([]))).toEqual(ids(CORE_ENTRIES));
  });
});

describe('loadLibrary', () => {
  it('gives the core packs, every installed pack and every homebrew pack, and their headers', async () => {
    setCorePackSource(coreSource);
    await installPack(testPack('one'), null);
    await installPack(testPack('two'), null);
    await seedHomebrew();

    const library = await loadLibrary();

    expect(ids(library.entries)).toEqual(
      ids([
        ...CORE_ENTRIES,
        ...libraryEntriesOf(testPack('one')),
        ...libraryEntriesOf(testPack('two')),
        homebrewItem('lantern', 1),
        ROPE,
      ]),
    );
    expect(library.packs.map((pack) => pack.id)).toEqual(['srd-5.1', 'one', 'two']);
    expect(library.packs[0]).toEqual(packHeaderOf(testPack('srd-5.1')));
    expect(library.homebrewPacks).toEqual([testHomebrewPack(), testHomebrewPack(OURS, 'Our Brew')]);
    expect(library.coreFailure).toBeNull();
  });

  it('still gives the rest when a core pack fails to load, and says so', async () => {
    const error = new Error('Failed to fetch');
    setCorePackSource((id) => (id === 'srd-5.1' ? Promise.reject(error) : coreSource(id)));
    await installPack(testPack('one'), null);
    await db.homebrewPacks.put(testHomebrewPack());
    await db.homebrewEntries.bulkPut([homebrewItem('lantern', 1)]);

    const library = await loadLibrary();

    expect(ids(library.entries)).toEqual(
      ids([...libraryEntriesOf(testPack('one')), homebrewItem('lantern', 1)]),
    );
    expect(library.packs.map((pack) => pack.id)).toEqual(['one']);
    expect(library.coreFailure).toEqual({ error });
  });
});

describe('loadCorePacks', () => {
  it('gives the SRD, the only core pack', async () => {
    const source = vi.fn(coreSource);
    setCorePackSource(source);

    expect(await loadCorePacks()).toEqual({ packs: [testPack('srd-5.1')], coreFailure: null });
    expect(source.mock.calls).toEqual([['srd-5.1']]);
  });

  it('gives the failure instead of throwing', async () => {
    const error = new Error('Failed to fetch');
    setCorePackSource(() => Promise.reject(error));

    expect(await loadCorePacks()).toEqual({ packs: [], coreFailure: { error } });
  });

  it('gives no packs and no failure without a source', async () => {
    expect(await loadCorePacks()).toEqual({ packs: [], coreFailure: null });
  });
});

describe('loadCampaignLibrary', () => {
  it('gives the core packs, only the packs switched on, every pack header and the campaign', async () => {
    setCorePackSource(coreSource);
    await installPack(testPack('on'), null);
    await installPack(testPack('off'), null);
    await seedHomebrew();
    const created = await createCampaign(validName('Campaign'));
    await setCampaignPack(created.id, 'on', true);
    await setCampaignPack(created.id, OURS, true);

    const library = await loadCampaignLibrary(created.id);

    expect(ids(library.entries)).toEqual(
      ids([...CORE_ENTRIES, ...libraryEntriesOf(testPack('on')), ROPE]),
    );
    expect(library.packs.map((pack) => pack.id)).toEqual(['srd-5.1', 'off', 'on']);
    expect(library.homebrewPacks.map((pack) => pack.id)).toEqual(['homebrew', OURS]);
    expect(library.campaign).toMatchObject({ id: created.id, packIds: ['on', OURS] });
  });

  it('gives the core packs in every campaign, also one that still lists the SRD or switched it off', async () => {
    setCorePackSource(coreSource);
    await seedHomebrew();
    const fresh = await createCampaign(validName('Fresh'));
    const listed = await createCampaign(validName('Listed'));
    await setCampaignPack(listed.id, 'srd-5.1', true);
    const off = await createCampaign(validName('Off'));
    await setCampaignPack(off.id, 'srd-5.1', true);
    await setCampaignPack(off.id, 'srd-5.1', false);

    for (const campaign of [fresh, listed, off]) {
      expect(ids((await loadCampaignLibrary(campaign.id)).entries)).toEqual(ids(CORE_ENTRIES));
    }
  });

  it('says so when the core rules fail to load', async () => {
    const error = new Error('Failed to fetch');
    setCorePackSource(() => Promise.reject(error));
    const campaign = await createCampaign(validName('Campaign'));

    expect((await loadCampaignLibrary(campaign.id)).coreFailure).toEqual({ error });
  });

  it('refuses a campaign that does not exist', async () => {
    await expect(loadCampaignLibrary('gone')).rejects.toThrow('does not exist');
  });
});

describe('getEntry', () => {
  it('finds an entry in a core pack, an installed pack or any homebrew pack', async () => {
    setCorePackSource(coreSource);
    await installPack(testPack('test-book'), null);
    await installPack(testPack('phb-2014'), null);
    await seedHomebrew();

    expect(await getEntry('srd-5.1:spell:fireball')).toMatchObject({ packId: 'srd-5.1', type: 'spell' });
    expect(await getEntry('phb-2014:spell:fireball')).toMatchObject({ packId: 'phb-2014', type: 'spell' });
    expect(await getEntry('test-book:tool:thieves-tools')).toMatchObject({ packId: 'test-book', type: 'tool' });
    expect(await getEntry('homebrew:magic-item:lantern')).toEqual(homebrewItem('lantern', 1));
    expect(await getEntry('homebrew-ours:magic-item:rope')).toEqual(ROPE);
  });

  it('gives undefined for an entry that is not there', async () => {
    await installPack(testPack('test-book'), null);

    expect(await getEntry('test-book:spell:wish')).toBeUndefined();
    expect(await getEntry('srd-5.1:spell:fireball')).toBeUndefined();
    expect(await getEntry('phb-2014:spell:fireball')).toBeUndefined();
    expect(await getEntry('homebrew:item:rope')).toBeUndefined();
  });
});

describe('homebrew', () => {
  it('saves and deletes an entry', async () => {
    await db.homebrewPacks.put(testHomebrewPack());
    await saveHomebrewEntry(homebrewItem('lantern', 1));
    await saveHomebrewEntry(homebrewItem('lantern', 2, { rarity: 'rare' }));

    expect(await db.homebrewEntries.toArray()).toEqual([homebrewItem('lantern', 2, { rarity: 'rare' })]);

    await deleteHomebrewEntry('homebrew:magic-item:lantern');
    expect(await db.homebrewEntries.count()).toBe(0);
  });

  it('shows a saved entry in the library, edited in place, and leaves it after a delete', async () => {
    await db.homebrewPacks.put(testHomebrewPack());
    await saveHomebrewEntry(homebrewItem('lantern', 1));
    expect((await loadLibrary()).entries).toEqual([homebrewItem('lantern', 1)]);

    await saveHomebrewEntry(homebrewItem('lantern', 2, { name: 'Ember Lantern' }));
    expect((await loadLibrary()).entries).toEqual([homebrewItem('lantern', 2, { name: 'Ember Lantern' })]);

    await deleteHomebrewEntry('homebrew:magic-item:lantern');
    expect((await loadLibrary()).entries).toEqual([]);
  });

  it('refuses an entry outside the homebrew pack', async () => {
    const elsewhere = homebrewItem('lantern', 1, { id: 'test-book:magic-item:lantern' });

    await expect(saveHomebrewEntry({ ...elsewhere, id: 'test-book:magic-item:lantern' })).rejects.toThrow(
      'Invalid homebrew entry.',
    );
    expect(await db.homebrewEntries.count()).toBe(0);
  });

  it('refuses an entry whose pack does not exist', async () => {
    await expect(saveHomebrewEntry(homebrewItem('lantern', 1, {}, 'homebrew-gone'))).rejects.toThrow('does not exist');
    expect(await db.homebrewEntries.count()).toBe(0);
  });
});

describe('homebrew packs', () => {
  it('creates a pack with a new homebrew id, shown live', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(4_000);

    const pack = await createHomebrewPack(validName('My Brew'));

    expect(pack.id).toMatch(/^homebrew-[0-9a-f-]{36}$/);
    expect(pack).toEqual({ id: pack.id, name: 'My Brew', createdAt: 4_000, updatedAt: 4_000 });
    expect(await readOnce(watchHomebrewPacks())).toEqual([pack]);
  });

  it('refuses a pack past the 100th', async () => {
    const full = Array.from({ length: 100 }, (_, index) => testHomebrewPack(`homebrew-${String(index)}`));
    await db.homebrewPacks.bulkPut(full);

    await expect(createHomebrewPack(validName('One more'))).rejects.toThrow('100');
    expect(await db.homebrewPacks.count()).toBe(100);
  });

  it('renames a pack and keeps its id and entries', async () => {
    await seedHomebrew();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(6_000);

    await renameHomebrewPack(OURS, validName('Our Brew 2'));

    expect(await db.homebrewPacks.get(OURS)).toEqual({ id: OURS, name: 'Our Brew 2', createdAt: 1, updatedAt: 6_000 });
    expect(await db.homebrewEntries.where('packId').equals(OURS).count()).toBe(1);
  });

  it('refuses a new pack with the name of another pack, in any case', async () => {
    await seedHomebrew();

    await expect(createHomebrewPack(validName('OUR BREW'))).rejects.toThrow('already a homebrew pack named');
    expect(await db.homebrewPacks.count()).toBe(2);
  });

  it('refuses to rename a pack to the name of another pack, and allows a case change of its own', async () => {
    await seedHomebrew();

    await expect(renameHomebrewPack(OURS, validName('homebrew'))).rejects.toThrow('already a homebrew pack named');
    expect((await db.homebrewPacks.get(OURS))?.name).toBe('Our Brew');

    await renameHomebrewPack(OURS, validName('OUR BREW'));
    expect((await db.homebrewPacks.get(OURS))?.name).toBe('OUR BREW');
  });

  it('refuses to rename a pack that does not exist', async () => {
    await expect(renameHomebrewPack('homebrew-gone', validName('Gone'))).rejects.toThrow('does not exist');
    expect(await db.homebrewPacks.count()).toBe(0);
  });

  it('deletes a pack with its entries and keeps the other packs', async () => {
    await seedHomebrew();

    await deleteHomebrewPack(OURS);

    expect(await db.homebrewPacks.toArray()).toEqual([testHomebrewPack()]);
    expect(await db.homebrewEntries.toArray()).toEqual([homebrewItem('lantern', 1)]);
  });

  it('copies an entry into another pack under a new id, made now, and keeps the original', async () => {
    await seedHomebrew();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(8_000);

    const copy = await copyOf('homebrew:magic-item:lantern', OURS);

    expect(copy.id).toMatch(/^homebrew-ours:magic-item:[0-9a-f-]{36}$/);
    expect(copy).toEqual({
      ...homebrewItem('lantern', 1),
      id: copy.id,
      packId: OURS,
      entry: { ...homebrewItem('lantern', 1).entry, id: copy.id },
      createdAt: 8_000,
      updatedAt: 8_000,
    });
    expect(await getEntry(copy.id)).toEqual(copy);
    expect(await getEntry('homebrew:magic-item:lantern')).toEqual(homebrewItem('lantern', 1));
  });

  it('copies a class with its features and subclasses, which belong to the copy, and keeps the originals', async () => {
    await seedHomebrew();
    const rows = libraryEntriesOf(testPack('homebrew')).map((entry) => ({ ...entry, createdAt: 1, updatedAt: 1 }));
    await db.homebrewEntries.bulkPut(rows);

    const copy = await copyOf('homebrew:class:fighter', OURS);

    const copySlug = copy.id.slice(`${OURS}:class:`.length);
    const copied = (await db.homebrewEntries.where('packId').equals(OURS).toArray()).flatMap((entry) => {
      if (entry.type === 'feature') {
        return [[entry.entry.name, entry.entry.owner]];
      }
      return entry.type === 'subclass' ? [[entry.entry.name, entry.entry.class]] : [];
    });
    expect(copied).toEqual(
      expect.arrayContaining([
        ['Second Wind', { type: 'class', slug: copySlug }],
        ['Champion', copySlug],
      ]),
    );
    expect(copied).toHaveLength(2);
    expect(await getEntry('homebrew:feature:second-wind')).toEqual(rows.find((row) => row.id === 'homebrew:feature:second-wind'));
    expect(await getEntry('homebrew:subclass:champion')).toEqual(rows.find((row) => row.id === 'homebrew:subclass:champion'));
  });

  it('refuses to copy into the same pack, into a missing pack, or an entry that is gone', async () => {
    await seedHomebrew();

    await expect(copyHomebrewEntry('homebrew:magic-item:lantern', 'homebrew')).rejects.toThrow('own pack');
    await expect(copyHomebrewEntry('homebrew:magic-item:lantern', 'homebrew-gone')).rejects.toThrow('does not exist');
    await expect(copyHomebrewEntry('homebrew:magic-item:gone', OURS)).rejects.toThrow('does not exist');
    expect(await db.homebrewEntries.count()).toBe(2);
  });

  it('refuses to copy an entry into a pack that has one of its type with that name, and copies nothing', async () => {
    await seedHomebrew();
    await db.homebrewEntries.put(homebrewItem('lamp', 1, { name: ' LANTERN OF GEFERA ' }, OURS));

    expect(await copyHomebrewEntry('homebrew:magic-item:lantern', OURS)).toEqual({ ok: false, reason: 'entryNameTaken' });
    expect(await db.homebrewEntries.count()).toBe(3);
  });
});
