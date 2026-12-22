import type { PackFile } from '@/domain/pack';
import { parsePack } from '@/domain/packSchema';
import { setCorePackSource } from '@/platform/storage/packs';

export function corePackPath(id: string): string {
  return `/packs/${id}.json`;
}

const loading = new Map<string, Promise<PackFile>>();

// Tauri answers a missing file with index.html and status 200, which parsePack refuses as invalid.
async function fetchCorePack(id: string): Promise<PackFile> {
  const response = await fetch(corePackPath(id));
  if (!response.ok) {
    throw new Error(`The core rules pack ${id} could not be read (status ${String(response.status)}).`);
  }
  const result = parsePack(await response.text());
  if (!result.ok) {
    throw new Error(`The core rules pack ${id} could not be read (${result.reason}).`);
  }
  if (result.pack.id !== id) {
    throw new Error(`The core rules pack file for ${id} holds the pack ${result.pack.id}.`);
  }
  return result.pack;
}

// Each pack is loaded once per app start and kept in memory; a failed load is tried again on the next call.
export function loadCorePack(id: string): Promise<PackFile> {
  const loaded = loading.get(id);
  if (loaded !== undefined) {
    return loaded;
  }
  const next = fetchCorePack(id).catch((error: unknown) => {
    loading.delete(id);
    throw error;
  });
  loading.set(id, next);
  return next;
}

export function connectCorePacks(): void {
  setCorePackSource(loadCorePack);
}
