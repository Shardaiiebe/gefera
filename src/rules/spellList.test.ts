import { describe, expect, it } from 'vitest';
import type { Effect } from '@/domain/effects';
import { libraryOf, type FeatureOwner } from '@/domain/library';
import type { LibraryEntryOf } from '@/domain/pack';
import { listAdditions, mergedSpellLists, onSpellList, spellListOf, spellListsOf, widenedList } from './spellList';
import { ref, testLibrary } from './testLibrary';

const library = testLibrary();

function entry(type: 'spell' | 'class', slug: string) {
  const found = library.get(ref(type, slug));
  if (found === undefined) {
    throw new Error(`No test entry ${slug}.`);
  }
  return found;
}

describe('spellListOf', () => {
  it('puts the class list first and adds the lists and spells of its effects once each', () => {
    const list = spellListOf(
      'sorcerer',
      [
        { kind: 'spellList', lists: ['cleric'], spells: ['cure-wounds'] },
        { kind: 'spellList', lists: ['sorcerer', 'cleric'], spells: ['cure-wounds', 'guiding-bolt'] },
      ],
      () => true,
    );
    expect(list).toEqual({ classes: ['sorcerer', 'cleric'], spells: ['cure-wounds', 'guiding-bolt'] });
  });

  it('leaves out the spells the library lacks', () => {
    expect(spellListOf('tinker', [{ kind: 'spellList', spells: ['cure-wounds', 'doze-charm'] }], (slug) => slug !== 'doze-charm')).toEqual({
      classes: ['tinker'],
      spells: ['cure-wounds'],
    });
  });
});

describe('listAdditions', () => {
  const [base] = library.featuresOf({ type: 'class', slug: 'cleric' });
  if (base === undefined) {
    throw new Error('No test cleric feature.');
  }
  const feature = (slug: string, parent: string | null, effects: Effect[]): LibraryEntryOf<'feature'> => ({
    ...base,
    id: `${base.packId}:feature:${slug}`,
    entry: { ...base.entry, id: `${base.packId}:feature:${slug}`, parent, effects },
  });
  const additional = feature('additional-cleric-spells', null, [{ kind: 'spellList', spells: ['sunbeam'] }]);
  const cleric = [additional, feature('option', 'choice', [{ kind: 'spellList', spells: ['aid'] }]), feature('plain', null, [{ kind: 'note', label: 'Note', perLevel: ['note'] }])];
  const clericClass = library.bySlug('class', 'cleric');
  if (clericClass === undefined) {
    throw new Error('No test cleric class.');
  }
  const tinkerId = `${clericClass.packId}:class:tinker`;
  const tinkerList: Effect = { kind: 'spellList', spells: ['fire-bolt', 'guidance'] };
  const withArtificer = libraryOf(
    [...library.entries, { ...clericClass, id: tinkerId, entry: { ...clericClass.entry, id: tinkerId, name: 'Tinker', effects: [tinkerList] } }],
    [],
  );
  const classes = { ...withArtificer, featuresOf: ({ type, slug }: FeatureOwner) => (type === 'class' && slug === 'cleric' ? cleric : []) };

  it("takes the spellList effects of the top-level features of the class list and of every list the class's effects add", () => {
    expect(listAdditions('cleric', [], classes, () => false)).toEqual([{ kind: 'spellList', spells: ['sunbeam'] }]);
    expect(listAdditions('sorcerer', [{ kind: 'spellList', lists: ['cleric'] }], classes, () => false)).toEqual([{ kind: 'spellList', spells: ['sunbeam'] }]);
    expect(listAdditions('wizard', [], classes, () => false)).toEqual([]);
  });

  it("takes the spellList effects of the class entry of the class list and of every list the class's effects add", () => {
    expect(listAdditions('tinker', [], classes, () => false)).toEqual([tinkerList]);
    expect(listAdditions('wizard', [{ kind: 'spellList', lists: ['tinker', 'cleric'] }], classes, () => false)).toEqual([
      tinkerList,
      { kind: 'spellList', spells: ['sunbeam'] },
    ]);
  });

  it('leaves out a feature the character struck', () => {
    expect(listAdditions('cleric', [], classes, (entryId) => entryId === additional.id)).toEqual([]);
  });
});

describe('onSpellList', () => {
  it('holds a spell of one of its class lists or one it names, and nothing that is no spell', () => {
    expect(onSpellList({ classes: ['wizard', 'cleric'], spells: [] }, entry('spell', 'bless'))).toBe(true);
    expect(onSpellList({ classes: ['wizard'], spells: [] }, entry('spell', 'bless'))).toBe(false);
    expect(onSpellList({ classes: ['wizard'], spells: ['bless'] }, entry('spell', 'bless'))).toBe(true);
    expect(onSpellList({ classes: ['cleric'], spells: ['cleric'] }, entry('class', 'cleric'))).toBe(false);
  });
});

describe('widenedList', () => {
  const warlock = { classes: ['warlock'], spells: ['burning-hands'] };
  const lines = {
    spellcasting: [
      { key: 'cleric', list: { classes: ['cleric'], spells: [] } },
      { key: 'warlock', list: warlock },
      { key: 'sorcerer', list: { classes: ['sorcerer', 'warlock'], spells: [] } },
      { key: 'feat', list: null },
    ],
    classLists: {},
  };
  const plain = { classes: ['warlock'], spells: [] };

  it('takes the list of the line of the class making the choice when that line casts from the class list', () => {
    expect(widenedList(lines, 'warlock', 'warlock')).toBe(warlock);
  });

  it('falls back on the plain class list for a choice outside a class, or of a class that casts from another list', () => {
    expect(widenedList(lines, null, 'warlock')).toEqual(plain);
    expect(widenedList(lines, 'feat', 'warlock')).toEqual(plain);
    expect(widenedList(lines, 'sorcerer', 'warlock')).toEqual(plain);
    expect(widenedList(lines, 'cleric', 'warlock')).toEqual(plain);
    expect(widenedList(lines, 'ranger', 'warlock')).toEqual(plain);
  });

  it("falls back on the class list with its class's additions when the sheet has them", () => {
    const additions = { classes: ['warlock'], spells: ['grave-veil'] };
    expect(widenedList({ ...lines, classLists: { warlock: additions } }, null, 'warlock')).toBe(additions);
  });
});

describe('spellListsOf and mergedSpellLists', () => {
  it('takes the lists of the lines that have one and merges them without repeats', () => {
    const lists = spellListsOf([
      { list: { classes: ['cleric'], spells: ['sunbeam'] } },
      { list: null },
      { list: { classes: ['sorcerer', 'cleric'], spells: ['sunbeam', 'aid'] } },
    ]);
    expect(lists).toHaveLength(2);
    expect(mergedSpellLists(lists)).toEqual({ classes: ['cleric', 'sorcerer'], spells: ['sunbeam', 'aid'] });
  });
});
