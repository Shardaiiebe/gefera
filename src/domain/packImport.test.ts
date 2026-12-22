import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HOMEBREW_PACK_ID, libraryEntriesOf, PHB_PACK_ID, SRD_PACK_ID } from './pack';
import { planImport } from './packImport';
import { parsePack } from './packSchema';
import { testPack } from './testPacks';

const installed = [
  { id: SRD_PACK_ID, version: 1 },
  { id: 'test-book', version: 2 },
];

describe('planImport', () => {
  it('passes on the reason a file was refused', () => {
    expect(planImport({ ok: false, reason: 'invalid' }, installed)).toEqual({ kind: 'refused', reason: 'invalid' });
    expect(planImport({ ok: false, reason: 'newer-version' }, installed)).toEqual({
      kind: 'refused',
      reason: 'newer-version',
    });
    expect(planImport({ ok: false, reason: 'too-large' }, installed)).toEqual({ kind: 'refused', reason: 'too-large' });
  });

  it('installs the PHB like any other pack', () => {
    const pack = testPack(PHB_PACK_ID, 2);
    expect(planImport({ ok: true, pack }, [])).toEqual({ kind: 'install', pack });
  });

  it('refuses the reserved ids, whatever the version', () => {
    expect(planImport({ ok: true, pack: testPack(SRD_PACK_ID, 9) }, installed)).toEqual({
      kind: 'refused',
      reason: 'reserved',
    });
    expect(planImport({ ok: true, pack: testPack(HOMEBREW_PACK_ID) }, [])).toEqual({
      kind: 'refused',
      reason: 'reserved',
    });
    expect(planImport({ ok: true, pack: testPack('homebrew-0b6c1a3e-2f4d-4c8e-9a1b-7d5e3f2a1c0b') }, [])).toEqual({
      kind: 'refused',
      reason: 'reserved',
    });
  });

  it('installs a pack that is not installed yet', () => {
    const pack = testPack('test-book-two');
    expect(planImport({ ok: true, pack }, installed)).toEqual({ kind: 'install', pack });
  });

  it('refuses the installed version and a lower one', () => {
    expect(planImport({ ok: true, pack: testPack('test-book', 2) }, installed)).toEqual({
      kind: 'refused',
      reason: 'installed',
    });
    expect(planImport({ ok: true, pack: testPack('test-book', 1) }, installed)).toEqual({
      kind: 'refused',
      reason: 'older',
    });
  });

  it('replaces with a higher version and names the installed one', () => {
    const pack = testPack('test-book', 3);
    expect(planImport({ ok: true, pack }, installed)).toEqual({ kind: 'replace', pack, installedVersion: 2 });
  });
});

describe('the example pack in docs/examples', () => {
  it('passes the pack checks and holds spells, items, a magic item and an optional rule', () => {
    const result = parsePack(readFileSync('docs/examples/example-pack.json', 'utf8'));
    if (!result.ok) {
      throw new Error(`The example pack was refused (${result.reason}).`);
    }
    const { pack } = result;
    expect(pack.edition).toBe('2014');
    expect(pack.attribution).toBe('Example content written for Gefera.');
    expect(pack.entries.spells).toHaveLength(2);
    expect(pack.entries.items).toHaveLength(2);
    expect(pack.entries.magicItems).toHaveLength(1);
    expect(pack.optionalRules).toHaveLength(1);
    expect(libraryEntriesOf(pack)).toHaveLength(5);
    expect(planImport(result, [])).toEqual({ kind: 'install', pack });
  });
});
