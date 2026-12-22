import { describe, expect, it } from 'vitest';
import {
  entryTextLength,
  firstHomebrewPack,
  homebrewEntryId,
  homebrewPackId,
  isCorePackId,
  isEntryIdOf,
  isHomebrewPackId,
  isReservedPackId,
  libraryEntriesOf,
  libraryRefOf,
  packFileOf,
  packHeaderOf,
  PACK_ID_PATTERN,
  packIdOf,
  utf8ByteLength,
  withEntryRule,
  withSubclassTitle,
} from './pack';
import { testPack } from './testPacks';

describe('isEntryIdOf', () => {
  it.each<[string, boolean]>([
    ['srd-5.1:spell:fireball', true],
    ['srd-5.1:spell:a', true],
    ['srd-5.1:item:fireball', false],
    ['srd-5.1:spell:', false],
    ['srd-5.1:spell:Fireball', false],
    ['srd-5.1:spell:-fireball', false],
    ['srd-5.1:spell:fire_ball', false],
    ['srd-5.1:spell:fireball:extra', false],
    ['other:spell:fireball', false],
    [`srd-5.1:spell:${'a'.repeat(100)}`, true],
    [`srd-5.1:spell:${'a'.repeat(101)}`, false],
  ])('%s is a spell id of srd-5.1: %s', (id, expected) => {
    expect(isEntryIdOf(id, 'srd-5.1', 'spell')).toBe(expected);
  });

  it('knows rule ids', () => {
    expect(isEntryIdOf('test-book:rule:own-origin', 'test-book', 'rule')).toBe(true);
  });
});

describe('packIdOf', () => {
  it('reads the pack id up to the first colon', () => {
    expect(packIdOf('srd-5.1:magic-item:wand-of-fireballs')).toBe('srd-5.1');
    expect(packIdOf('no-colon')).toBe('no-colon');
  });
});

describe('homebrewEntryId', () => {
  it('puts the type and slug under the given homebrew pack', () => {
    expect(homebrewEntryId('homebrew', 'magic-item', '0b6f')).toBe('homebrew:magic-item:0b6f');
    expect(homebrewEntryId('homebrew-1a2b', 'spell', '0b6f')).toBe('homebrew-1a2b:spell:0b6f');
  });
});

describe('homebrew pack ids', () => {
  const uuid = '0b6c1a3e-2f4d-4c8e-9a1b-7d5e3f2a1c0b';

  it('makes a new pack id that fits the pack id pattern', () => {
    expect(homebrewPackId(uuid)).toBe(`homebrew-${uuid}`);
    expect(homebrewPackId(uuid)).toHaveLength(45);
    expect(PACK_ID_PATTERN.test(homebrewPackId(uuid))).toBe(true);
  });

  it.each<[string, boolean]>([
    ['homebrew', true],
    ['homebrew-0b6c1a3e-2f4d-4c8e-9a1b-7d5e3f2a1c0b', true],
    ['homebrew-x', true],
    ['homebrews', false],
    ['my-homebrew', false],
    ['srd-5.1', false],
  ])('%s is a homebrew pack id: %s', (id, expected) => {
    expect(isHomebrewPackId(id)).toBe(expected);
  });

  it('reserves the SRD and every homebrew pack id, not the PHB', () => {
    expect(['srd-5.1', 'phb-2014', 'homebrew', 'homebrew-x', 'test-book'].map(isReservedPackId)).toEqual([
      true,
      false,
      true,
      true,
      false,
    ]);
    expect(['srd-5.1', 'phb-2014', 'homebrew', 'phb'].map(isCorePackId)).toEqual([true, false, false, false]);
  });

  it('names the first homebrew pack Homebrew', () => {
    expect(firstHomebrewPack(5)).toEqual({ id: 'homebrew', name: 'Homebrew', createdAt: 5, updatedAt: 5 });
  });
});

describe('withEntryRule', () => {
  it('gives a stored row without a rule no rule, and leaves a row that has one as it is', () => {
    const [row] = libraryEntriesOf(testPack('test-book'));
    if (row === undefined) {
      throw new Error('The test pack has entries.');
    }
    const { rule, ...old } = row.entry;
    const stored = { ...row, entry: old };
    const tied = { ...row, entry: { ...row.entry, rule: 'test-book:rule:flanking' } };

    expect(rule).toBeNull();
    expect(withEntryRule(stored)).toEqual(row);
    expect(withEntryRule(row)).toBe(row);
    expect(withEntryRule(tied)).toBe(tied);
  });
});

describe('withSubclassTitle', () => {
  it('gives a stored subclass without a title its name as title, and leaves other rows as they are', () => {
    const rows = libraryEntriesOf(testPack('test-book'));
    const subclass = rows.find((row) => row.type === 'subclass');
    const feat = rows.find((row) => row.type === 'feat');
    if (subclass === undefined || feat === undefined) {
      throw new Error('The test pack has a subclass and a feat.');
    }
    const { title, ...old } = subclass.entry;
    const stored = { ...subclass, entry: old };

    expect(title).toBe('The Champion');
    expect(withSubclassTitle(stored)).toEqual({ ...subclass, entry: { ...subclass.entry, title: 'Champion' } });
    expect(withSubclassTitle(subclass)).toBe(subclass);
    expect(withSubclassTitle(feat)).toBe(feat);
  });
});

describe('libraryRefOf', () => {
  it('links to the entry and its pack', () => {
    expect(libraryRefOf({ id: 'p:spell:x', packId: 'p' })).toEqual({ packId: 'p', entryId: 'p:spell:x' });
  });
});

describe('libraryEntriesOf and packFileOf', () => {
  it('tags every entry with its pack and type', () => {
    const entries = libraryEntriesOf(testPack('mine'));

    expect(entries).toHaveLength(14);
    expect(entries.map((entry) => entry.type)).toEqual([
      'class',
      'subclass',
      'race',
      'subrace',
      'background',
      'feat',
      'feature',
      'spell',
      'item',
      'magic-item',
      'tool',
      'language',
      'creature',
      'reference',
    ]);
    expect(entries.every((entry) => entry.packId === 'mine' && entry.id === entry.entry.id)).toBe(true);
  });

  it('rebuilds the pack file from its header and entries in any order', () => {
    const pack = testPack('mine', 4);
    const header = { ...packHeaderOf(pack), entryCount: 14, importedAt: 99 };

    expect(packFileOf(header, libraryEntriesOf(pack).reverse())).toEqual(pack);
  });

  it('copies the header without entries or extra fields', () => {
    const installed = { ...testPack(), entryCount: 3, importedAt: 1 };
    const header = packHeaderOf(installed);

    expect(Object.keys(header)).toEqual([
      'format',
      'formatVersion',
      'id',
      'name',
      'version',
      'edition',
      'source',
      'licence',
      'attribution',
      'notices',
      'optionalRules',
    ]);
  });
});

describe('entryTextLength', () => {
  it('counts the text of every block', () => {
    expect(
      entryTextLength([
        { kind: 'paragraph', lead: 'Lead.', text: 'Text' },
        { kind: 'paragraph', lead: null, text: 'abc' },
        { kind: 'list', items: ['a', 'bc'] },
        { kind: 'table', caption: 'Cap', header: ['d8', 'Item'], rows: [['1', 'Rope']] },
      ]),
    ).toBe(5 + 4 + 3 + 3 + 3 + 6 + 5);
  });
});

describe('utf8ByteLength', () => {
  it.each<[string, number]>([
    ['', 0],
    ['abc', 3],
    ['é', 2],
    ['—', 3],
    ['🐉', 4],
    ['\ud83d', 3],
  ])('counts %j as %d bytes', (text, bytes) => {
    expect(utf8ByteLength(text)).toBe(bytes);
    expect(utf8ByteLength(text)).toBe(new TextEncoder().encode(text).length);
  });
});
