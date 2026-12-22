import type { Campaign } from '@/domain/campaign';
import { copiedHomebrewEntries, isCopyNameTaken, isPackNameTaken } from '@/domain/homebrewPack';
import { newId } from '@/domain/id';
import type { Name } from '@/domain/name';
import {
  CORE_PACK_IDS,
  HOMEBREW_PACKS_MAX,
  homebrewPackId,
  isCorePackId,
  isHomebrewPackId,
  isReservedPackId,
  libraryEntriesOf,
  packFileOf,
  packHeaderOf,
  packIdOf,
  type HomebrewEntry,
  type HomebrewPack,
  type InstalledPack,
  type LibraryEntry,
  type PackFile,
  type PackHeader,
} from '@/domain/pack';
import { isStorableHomebrewEntry, isStorableHomebrewPack } from '@/domain/packSchema';
import { db } from './db';
import { live } from './live';
import type { Subscribable } from './subscribable';

export type CorePackSource = (id: string) => Promise<PackFile>;

let coreSource: CorePackSource | null = null;

// Until a source is set, the core packs have no entries.
export function setCorePackSource(source: CorePackSource | null): void {
  coreSource = source;
}

async function coreEntries(): Promise<LibraryEntry[]> {
  const source = coreSource;
  if (source === null) {
    return [];
  }
  return (await Promise.all(CORE_PACK_IDS.map((id) => source(id)))).flatMap(libraryEntriesOf);
}

export function watchPacks(): Subscribable<readonly InstalledPack[]> {
  return live(() => db.packs.toArray());
}

export function watchHomebrewPacks(): Subscribable<readonly HomebrewPack[]> {
  return live(() => db.homebrewPacks.toArray());
}

function storedEntries(packIds: readonly string[]): Promise<LibraryEntry[]> {
  const imported = packIds.filter((id) => !isReservedPackId(id));
  const homebrew = packIds.filter(isHomebrewPackId);
  return db.transaction('r', db.packEntries, db.homebrewEntries, async () => [
    ...(await db.packEntries.where('packId').anyOf(imported).toArray()),
    ...(await db.homebrewEntries.where('packId').anyOf(homebrew).toArray()),
  ]);
}

export async function entriesOf(packIds: readonly string[]): Promise<LibraryEntry[]> {
  return [...(await coreEntries()), ...(await storedEntries(packIds))];
}

export interface Library {
  entries: LibraryEntry[];
  packs: PackHeader[];
  homebrewPacks: HomebrewPack[];
  coreFailure: { error: unknown } | null;
}

export interface CampaignLibrary extends Library {
  campaign: Campaign;
}

export interface CorePacks {
  packs: PackFile[];
  coreFailure: { error: unknown } | null;
}

type CoreLoad = { pack: PackFile } | { error: unknown };

export async function loadCorePacks(): Promise<CorePacks> {
  const source = coreSource;
  if (source === null) {
    return { packs: [], coreFailure: null };
  }
  const loads = await Promise.all(
    CORE_PACK_IDS.map(async (id): Promise<CoreLoad> => {
      try {
        return { pack: await source(id) };
      } catch (error: unknown) {
        return { error };
      }
    }),
  );
  const failed = loads.find((load) => 'error' in load);
  return {
    packs: loads.flatMap((load) => ('pack' in load ? [load.pack] : [])),
    coreFailure: failed === undefined ? null : { error: failed.error },
  };
}

interface StoredLibrary {
  installed: InstalledPack[];
  homebrewPacks: HomebrewPack[];
  entries: LibraryEntry[];
}

type PackIdsOf = (installed: readonly InstalledPack[], homebrewPacks: readonly HomebrewPack[]) => readonly string[];

function readStored(packIdsOf: PackIdsOf): Promise<StoredLibrary> {
  const tables = [db.packs, db.homebrewPacks, db.packEntries, db.homebrewEntries];
  return db.transaction('r', tables, async () => {
    const installed = await db.packs.toArray();
    const homebrewPacks = await db.homebrewPacks.toArray();
    return { installed, homebrewPacks, entries: await storedEntries(packIdsOf(installed, homebrewPacks)) };
  });
}

function libraryOf(core: CorePacks, { installed, homebrewPacks, entries }: StoredLibrary): Library {
  return {
    entries: [...core.packs.flatMap(libraryEntriesOf), ...entries],
    packs: [...core.packs.map(packHeaderOf), ...installed],
    homebrewPacks,
    coreFailure: core.coreFailure,
  };
}

export async function loadLibrary(): Promise<Library> {
  const core = await loadCorePacks();
  return libraryOf(
    core,
    await readStored((installed, homebrewPacks) => [...installed, ...homebrewPacks].map((pack) => pack.id)),
  );
}

export async function loadCampaignLibrary(campaignId: string): Promise<CampaignLibrary> {
  const campaign = await db.campaigns.get(campaignId);
  if (campaign === undefined) {
    throw new Error(`Campaign ${campaignId} does not exist.`);
  }
  const core = await loadCorePacks();
  return { ...libraryOf(core, await readStored(() => campaign.packIds)), campaign };
}

export async function getEntry(id: string): Promise<LibraryEntry | undefined> {
  const packId = packIdOf(id);
  if (isCorePackId(packId)) {
    return coreSource === null ? undefined : libraryEntriesOf(await coreSource(packId)).find((entry) => entry.id === id);
  }
  return isHomebrewPackId(packId) ? db.homebrewEntries.get(id) : db.packEntries.get(id);
}

// Runs inside a transaction over packs and packEntries.
export async function putPack(pack: PackFile, now: number): Promise<void> {
  const entries = libraryEntriesOf(pack);
  await db.packEntries.where('packId').equals(pack.id).delete();
  await db.packEntries.bulkPut(entries);
  await db.packs.put({ ...packHeaderOf(pack), entryCount: entries.length, importedAt: now });
}

// Runs inside a transaction over packs and packEntries.
export async function readPackFiles(): Promise<PackFile[]> {
  const headers = await db.packs.toArray();
  return Promise.all(
    headers.map(async (header) => packFileOf(header, await db.packEntries.where('packId').equals(header.id).toArray())),
  );
}

export function readInstalledPacks(): Promise<InstalledPack[]> {
  return db.packs.toArray();
}

export type InstallResult = { ok: true } | { ok: false; installedVersion: number | null };

export async function installPack(pack: PackFile, expectedVersion: number | null): Promise<InstallResult> {
  if (isReservedPackId(pack.id)) {
    throw new Error(`The pack id ${pack.id} is reserved.`);
  }
  return db.transaction('rw', db.packs, db.packEntries, async (): Promise<InstallResult> => {
    const installedVersion = (await db.packs.get(pack.id))?.version ?? null;
    if (installedVersion !== expectedVersion) {
      return { ok: false, installedVersion };
    }
    await putPack(pack, Date.now());
    return { ok: true };
  });
}

export async function removePack(id: string): Promise<void> {
  await db.transaction('rw', db.packs, db.packEntries, async () => {
    await db.packEntries.where('packId').equals(id).delete();
    await db.packs.delete(id);
  });
}

export async function createHomebrewPack(name: Name): Promise<HomebrewPack> {
  const now = Date.now();
  const pack: HomebrewPack = { id: homebrewPackId(newId()), name, createdAt: now, updatedAt: now };
  if (!isStorableHomebrewPack(pack)) {
    throw new Error('Invalid homebrew pack.');
  }
  await db.transaction('rw', db.homebrewPacks, async () => {
    const packs = await db.homebrewPacks.toArray();
    if (packs.length >= HOMEBREW_PACKS_MAX) {
      throw new Error(`There are already ${String(HOMEBREW_PACKS_MAX)} homebrew packs.`);
    }
    refuseTakenName(name, packs);
    await db.homebrewPacks.add(pack);
  });
  return pack;
}

function refuseTakenName(name: Name, otherPacks: readonly HomebrewPack[]): void {
  if (isPackNameTaken(name, otherPacks.map((pack) => pack.name))) {
    throw new Error(`There is already a homebrew pack named ${name}.`);
  }
}

async function homebrewPackOf(id: string): Promise<HomebrewPack> {
  const pack = await db.homebrewPacks.get(id);
  if (pack === undefined) {
    throw new Error(`Homebrew pack ${id} does not exist.`);
  }
  return pack;
}

export async function renameHomebrewPack(id: string, name: Name): Promise<void> {
  await db.transaction('rw', db.homebrewPacks, async () => {
    const renamed = { ...(await homebrewPackOf(id)), name, updatedAt: Date.now() };
    if (!isStorableHomebrewPack(renamed)) {
      throw new Error('Invalid homebrew pack.');
    }
    refuseTakenName(name, await db.homebrewPacks.filter((pack) => pack.id !== id).toArray());
    await db.homebrewPacks.put(renamed);
  });
}

export async function deleteHomebrewPack(id: string): Promise<void> {
  await db.transaction('rw', db.homebrewPacks, db.homebrewEntries, async () => {
    await db.homebrewEntries.where('packId').equals(id).delete();
    await db.homebrewPacks.delete(id);
  });
}

export async function saveHomebrewEntry(entry: HomebrewEntry): Promise<void> {
  if (!isStorableHomebrewEntry(entry)) {
    throw new Error('Invalid homebrew entry.');
  }
  await db.transaction('rw', db.homebrewPacks, db.homebrewEntries, async () => {
    await homebrewPackOf(entry.packId);
    await db.homebrewEntries.put(entry);
  });
}

export type CopyHomebrewResult = { ok: true; copy: HomebrewEntry } | { ok: false; reason: 'entryNameTaken' };

export async function copyHomebrewEntry(entryId: string, targetPackId: string): Promise<CopyHomebrewResult> {
  return db.transaction('rw', db.homebrewPacks, db.homebrewEntries, async () => {
    const entry = await db.homebrewEntries.get(entryId);
    if (entry === undefined) {
      throw new Error(`Homebrew entry ${entryId} does not exist.`);
    }
    if (entry.packId === targetPackId) {
      throw new Error('An entry is not copied into its own pack.');
    }
    await homebrewPackOf(targetPackId);
    const packRows = await db.homebrewEntries.where('packId').equals(entry.packId).toArray();
    const copies = copiedHomebrewEntries(entry, packRows, targetPackId, newId, Date.now());
    if (isCopyNameTaken(copies, await db.homebrewEntries.where('packId').equals(targetPackId).toArray())) {
      return { ok: false, reason: 'entryNameTaken' };
    }
    await db.homebrewEntries.bulkAdd(copies);
    return { ok: true, copy: copies[0] };
  });
}

export async function deleteHomebrewEntry(id: string): Promise<void> {
  await db.homebrewEntries.delete(id);
}
