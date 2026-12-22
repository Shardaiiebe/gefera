import { describe, expect, it } from 'vitest';
import { libraryEntriesOf, packHeaderOf, PHB_PACK_ID, type PackHeader } from '@/domain/pack';
import type { ImportRefusal } from '@/domain/packImport';
import { homebrewItem, testHomebrewPack, testPack } from '@/domain/testPacks';
import { i18n } from '@/i18n/i18n';
import {
  campaignPackRows,
  copyTargets,
  coreRuleSwitches,
  entryCount,
  packMeta,
  packOutcomeText,
  sortPacks,
  staleInstallOutcome,
} from './packsView';

const t = i18n.t;

function header(id: string, name: string, version = 1): PackHeader {
  return packHeaderOf({ ...testPack(id, version), name });
}

const srd = { ...header('srd-5.1', 'SRD 5.1'), optionalRules: [] };
const phb = { ...header(PHB_PACK_ID, 'Main book'), optionalRules: [] };
const testBook = header('test-book', 'Test Book');
const example = header('example', 'Example pack');

describe('sortPacks', () => {
  it('puts the SRD first and the rest in name order, the PHB among them', () => {
    expect(sortPacks([testBook, phb, example, srd]).map((pack) => pack.id)).toEqual([
      'srd-5.1',
      'example',
      PHB_PACK_ID,
      'test-book',
    ]);
  });
});

describe('entryCount', () => {
  it('counts the entries of one pack only', () => {
    const entries = [
      ...libraryEntriesOf(testPack('test-book')),
      ...libraryEntriesOf(testPack('example')),
      homebrewItem('lantern', 1),
    ];
    expect(entryCount(entries, 'test-book')).toBe(14);
    expect(entryCount(entries, 'gone')).toBe(0);
  });
});

describe('packMeta', () => {
  it('gives the version, the edition and the entry count', () => {
    expect(packMeta(header('test-book', 'Test Book', 3), 5, t)).toBe('Version 3 · 2014 rules · 5 entries');
    expect(packMeta(testBook, 1, t)).toBe('Version 1 · 2014 rules · 1 entry');
  });
});

describe('packOutcomeText', () => {
  const refused = (reason: ImportRefusal) => packOutcomeText({ kind: 'refused', reason }, t);

  it('words every refusal', () => {
    expect(refused('invalid')).toBe('This file is not a Gefera pack.');
    expect(refused('newer-version')).toBe('This pack needs a newer version of Gefera.');
    expect(refused('too-large')).toBe('This file is too large.');
    expect(refused('reserved')).toBe("This pack can't take the place of the SRD or Homebrew.");
    expect(refused('installed')).toBe('Already installed.');
    expect(refused('older')).toBe('A newer version is installed.');
  });

  it('words an install, an update and a removal', () => {
    expect(packOutcomeText({ kind: 'installed', name: 'Example pack' }, t)).toBe('Installed Example pack.');
    expect(packOutcomeText({ kind: 'updated', name: 'Example pack', version: 3 }, t)).toBe(
      'Updated Example pack to version 3.',
    );
    expect(packOutcomeText({ kind: 'removed', name: 'Example pack' }, t)).toBe('Removed Example pack.');
  });
});

describe('staleInstallOutcome', () => {
  it('words an install that found the same or a newer version stored meanwhile as a refusal', () => {
    expect(staleInstallOutcome(testPack('test-book', 2), 2)).toEqual({ kind: 'refused', reason: 'installed' });
    expect(staleInstallOutcome(testPack('test-book', 2), 3)).toEqual({ kind: 'refused', reason: 'older' });
  });

  it('has no refusal for an older version or a removal meanwhile', () => {
    expect(staleInstallOutcome(testPack('test-book', 3), 2)).toBeNull();
    expect(staleInstallOutcome(testPack('test-book', 3), null)).toBeNull();
  });
});

describe('copyTargets', () => {
  it('offers the other homebrew packs in name order', () => {
    const packs = [
      testHomebrewPack('homebrew', 'Homebrew'),
      testHomebrewPack('homebrew-b', 'Brew'),
      testHomebrewPack('homebrew-a', 'Ale'),
    ];
    expect(copyTargets(packs, 'homebrew-b').map((pack) => pack.id)).toEqual(['homebrew-a', 'homebrew']);
    expect(copyTargets([testHomebrewPack()], 'homebrew')).toEqual([]);
  });
});

describe('coreRuleSwitches', () => {
  it('lists the optional rules of every core pack in order, each on or off for the campaign', () => {
    const feats = { id: 'srd-5.1:rule:feats', name: 'Feats', text: [] };
    const multiclassing = { id: 'test-core:rule:multiclassing', name: 'Multiclassing', text: [] };
    const switches = coreRuleSwitches([{ optionalRules: [feats] }, { optionalRules: [multiclassing] }], {
      optionalRules: ['srd-5.1:rule:feats'],
    });
    expect(switches).toEqual([
      { id: 'srd-5.1:rule:feats', name: 'Feats', on: true },
      { id: 'test-core:rule:multiclassing', name: 'Multiclassing', on: false },
    ]);
  });

  it('lists nothing when no core pack loaded', () => {
    expect(coreRuleSwitches([], { optionalRules: ['srd-5.1:rule:feats'] })).toEqual([]);
  });
});

describe('campaignPackRows', () => {
  it('lists packs in name order, marks the packs that are on, and offers rules only under a pack that is on', () => {
    const rows = campaignPackRows([testBook, example], [], {
      packIds: ['srd-5.1', 'test-book', 'gone'],
      optionalRules: ['test-book:rule:flanking', 'example:rule:flanking'],
    });
    expect(rows).toEqual([
      { id: 'example', name: 'Example pack', on: false, homebrew: false, rules: [] },
      {
        id: 'test-book',
        name: 'Test Book',
        on: true,
        homebrew: false,
        rules: [{ id: 'test-book:rule:flanking', name: 'Flanking', on: true }],
      },
    ]);
  });

  it('lists homebrew packs last in name order, marked as homebrew and without rules', () => {
    const homebrewPacks = [testHomebrewPack('homebrew', 'Homebrew'), testHomebrewPack('homebrew-a', 'Ale')];
    const rows = campaignPackRows([testBook], homebrewPacks, { packIds: ['homebrew'], optionalRules: [] });
    expect(rows.map(({ id, on, homebrew, rules }) => ({ id, on, homebrew, rules }))).toEqual([
      { id: 'test-book', on: false, homebrew: false, rules: [] },
      { id: 'homebrew-a', on: false, homebrew: true, rules: [] },
      { id: 'homebrew', on: true, homebrew: true, rules: [] },
    ]);
  });

  it('shows a rule that is off', () => {
    const rows = campaignPackRows([testBook], [], { packIds: ['test-book'], optionalRules: [] });
    expect(rows[0]?.rules).toEqual([{ id: 'test-book:rule:flanking', name: 'Flanking', on: false }]);
  });

  it('lists nothing without imported or homebrew packs', () => {
    expect(campaignPackRows([], [], { packIds: ['srd-5.1'], optionalRules: [] })).toEqual([]);
  });
});
