import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CORE_PACK_IDS, CORE_RULE_IDS, type PackFile } from '@/domain/pack';
import { coreRulesProblems, missingListedSpells } from '@/domain/packIntegrity';
import { parsePack } from '@/domain/packSchema';
import { packFilePath, testPack } from '@/domain/testPacks';
import { CLASS_DEFAULTS } from '@/rules/classDefaults';

async function freshBundled() {
  vi.resetModules();
  return import('./bundled');
}

function answer(body: string, status = 200) {
  return vi.fn(() => Promise.resolve(new Response(body, { status })));
}

function answerPacks() {
  return vi.fn((path: string) => {
    const id = /^\/packs\/(.+)\.json$/.exec(path)?.[1] ?? '';
    return Promise.resolve(new Response(JSON.stringify(testPack(id))));
  });
}

function bundledFile(id: string): PackFile {
  const result = parsePack(readFileSync(packFilePath(id), 'utf8'));
  if (!result.ok) {
    throw new Error(`The ${id} pack is ${result.reason}.`);
  }
  return result.pack;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('loadCorePack', () => {
  it('fetches each core pack file once and keeps it', async () => {
    const fetch = answerPacks();
    vi.stubGlobal('fetch', fetch);
    const { loadCorePack, corePackPath } = await freshBundled();

    expect(await loadCorePack('srd-5.1')).toEqual(testPack('srd-5.1'));
    expect(await loadCorePack('second')).toEqual(testPack('second'));
    await loadCorePack('srd-5.1');
    await loadCorePack('second');

    expect(corePackPath('second')).toBe('/packs/second.json');
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenNthCalledWith(1, '/packs/srd-5.1.json');
    expect(fetch).toHaveBeenNthCalledWith(2, '/packs/second.json');
  });

  it('refuses a missing file, also when the app answers it with index.html', async () => {
    vi.stubGlobal('fetch', answer('Not found', 404));
    const first = await freshBundled();
    await expect(first.loadCorePack('second')).rejects.toThrow('second could not be read (status 404)');

    vi.stubGlobal('fetch', answer('<!DOCTYPE html><html></html>'));
    const second = await freshBundled();
    await expect(second.loadCorePack('second')).rejects.toThrow('invalid');
  });

  it('refuses a file that holds another pack', async () => {
    vi.stubGlobal('fetch', answer(JSON.stringify(testPack('test-book'))));
    const { loadCorePack } = await freshBundled();
    await expect(loadCorePack('srd-5.1')).rejects.toThrow('test-book');
  });

  it('tries again after a failed load and keeps the pack that loaded', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(testPack('srd-5.1'))))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(new Response(JSON.stringify(testPack('second'))));
    vi.stubGlobal('fetch', fetch);
    const { loadCorePack } = await freshBundled();

    await loadCorePack('srd-5.1');
    await expect(loadCorePack('second')).rejects.toThrow('Failed to fetch');
    expect((await loadCorePack('second')).id).toBe('second');
    expect((await loadCorePack('srd-5.1')).id).toBe('srd-5.1');
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('gives library storage the core entries once connected', async () => {
    vi.stubGlobal('fetch', answerPacks());
    const { connectCorePacks } = await freshBundled();
    const { getEntry, setCorePackSource } = await import('@/platform/storage/packs');

    connectCorePacks();

    expect((await getEntry('srd-5.1:spell:fireball'))?.id).toBe('srd-5.1:spell:fireball');
    expect(await getEntry('phb-2014:spell:fireball')).toBeUndefined();
    setCorePackSource(null);
  });
});

describe('the bundled core pack files', () => {
  it('declare exactly the core optional rules', () => {
    expect(CORE_PACK_IDS.flatMap((id) => bundledFile(id).optionalRules.map((rule) => rule.id))).toEqual([
      ...CORE_RULE_IDS,
    ]);
  });

  it('are format 4 SRD files, the SRD classes with their progression', () => {
    const formatVersion = (id: string) =>
      (JSON.parse(readFileSync(packFilePath(id), 'utf8')) as { formatVersion: unknown }).formatVersion;
    expect(formatVersion('srd-5.1')).toBe(4);
    const classes = bundledFile('srd-5.1').entries.classes;
    expect(classes.map((entry) => entry.id.slice('srd-5.1:class:'.length))).toEqual(Object.keys(CLASS_DEFAULTS));
    for (const entry of classes) {
      expect(entry.progression).toEqual(CLASS_DEFAULTS[entry.id.slice('srd-5.1:class:'.length)]);
    }
  });

  it('pass the pack schema', () => {
    for (const id of CORE_PACK_IDS) {
      expect(parsePack(JSON.stringify(bundledFile(id)))).toEqual({ ok: true, pack: bundledFile(id) });
    }
  });

  it('hold references that resolve within the core rules', () => {
    expect(coreRulesProblems(CORE_PACK_IDS.map(bundledFile))).toEqual([]);
  });

  it('list only spells the core rules have on their spell lists', () => {
    expect(missingListedSpells(CORE_PACK_IDS.map(bundledFile))).toEqual([]);
  });
});
