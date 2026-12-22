import { describe, expect, it } from 'vitest';
import { CLASS_DEFAULTS } from '@/rules/classDefaults';
import {
  libraryEntriesOf,
  packHeaderOf,
  type ClassEntryV1,
  type EntryTypeV1,
  type EntryV1Of,
  type PackFileV1,
  type PackFileV2,
} from './pack';
import {
  isLibraryEntryV1,
  minimalProgression,
  savesFromFacts,
  upgradeLibraryEntryV1,
  upgradePackV1,
  upgradePackV2,
  type LibraryEntryV1,
} from './packUpgrade';
import { homebrewItem, testPack, testPackV1 } from './testPacks';

function rowsOf(pack: PackFileV1): LibraryEntryV1[] {
  const wrap = <T extends EntryTypeV1>(type: T, entries: readonly EntryV1Of<T>[]) =>
    entries.map((entry) => ({ id: entry.id, packId: pack.id, type, entry }));
  const { entries } = pack;
  return [
    ...wrap('class', entries.classes),
    ...wrap('subclass', entries.subclasses),
    ...wrap('race', entries.races),
    ...wrap('subrace', entries.subraces),
    ...wrap('background', entries.backgrounds),
    ...wrap('feat', entries.feats),
    ...wrap('feature', entries.features),
    ...wrap('spell', entries.spells),
    ...wrap('item', entries.items),
    ...wrap('magic-item', entries.magicItems),
    ...wrap('tool', entries.tools),
    ...wrap('language', entries.languages),
    ...wrap('reference', entries.references),
  ];
}

function withClass(pack: PackFileV1, change: Partial<ClassEntryV1>): PackFileV1 {
  const [fighter] = pack.entries.classes;
  if (fighter === undefined) {
    throw new Error('The test pack has a class.');
  }
  return { ...pack, entries: { ...pack.entries, classes: [{ ...fighter, ...change }] } };
}

describe('savesFromFacts', () => {
  it('reads the abilities named in the Saving Throws fact, in ability order', () => {
    expect(savesFromFacts([{ label: 'Saving Throws', value: 'Intelligence, Constitution' }])).toEqual(['con', 'int']);
    expect(savesFromFacts([{ label: 'saving throws', value: 'Wisdom and Charisma' }])).toEqual(['wis', 'cha']);
  });

  it('finds none without the fact or with names it does not know', () => {
    expect(savesFromFacts([{ label: 'Armor', value: 'Strength' }])).toEqual([]);
    expect(savesFromFacts([{ label: 'Saving Throws', value: 'Luck, Courage' }])).toEqual([]);
  });
});

describe('upgradePackV1', () => {
  it('keeps the header, sets format 2 and gives every entry no effects', () => {
    const v1 = testPackV1('test-book', 4);
    const upgraded = upgradePackV1(v1);

    expect(upgraded.formatVersion).toBe(2);
    expect(packHeaderOf(upgradePackV2(upgraded))).toEqual(packHeaderOf(testPack('test-book', 4)));
    expect(libraryEntriesOf(upgradePackV2(upgraded)).map((entry) => entry.entry.effects)).toEqual(Array(13).fill([]));
  });

  it('fills the rules fields with nothing yet', () => {
    const { entries } = upgradePackV1(testPackV1());

    expect(entries.subclasses[0]).toMatchObject({ spellcasting: null, title: 'The Champion' });
    expect(entries.races[0]).toMatchObject({ size: null });
    expect(entries.subraces[0]).toMatchObject({ size: null });
    expect(entries.feats[0]).toMatchObject({ requires: null, prerequisite: 'Strength 13 or higher' });
    expect(entries.features[0]).toMatchObject({ requires: null, level: 1 });
    expect(entries.items[0]).toMatchObject({ weapon: null, armor: null, bundle: 20 });
    expect(entries.magicItems[0]).toMatchObject({ weapon: null, armor: null, charges: { max: 7 } });
  });

  it('gives a class with an SRD class slug that class’s progression', () => {
    const [fighter] = upgradePackV1(testPackV1()).entries.classes;
    expect(fighter?.progression).toEqual(CLASS_DEFAULTS.fighter);

    const [cleric] = upgradePackV1(withClass(testPackV1(), { id: 'test-pack:class:cleric' })).entries.classes;
    expect(cleric?.progression).toEqual(CLASS_DEFAULTS.cleric);
  });

  it('gives another class a minimal progression with the saves its facts name', () => {
    const facts = [{ label: 'Saving Throws', value: 'Constitution, Intelligence' }];
    const [tinker] = upgradePackV1(withClass(testPackV1(), { id: 'test-pack:class:tinker', facts })).entries.classes;

    expect(tinker?.progression).toEqual(minimalProgression(['con', 'int']));
    expect(tinker?.progression).toEqual({
      saves: ['con', 'int'],
      proficiencies: [],
      multiclass: { prerequisites: [], proficiencies: [] },
      spellcasting: null,
      subclassLevel: 3,
      asiLevels: [4, 8, 12, 16, 19],
      startingEquipment: { fixed: [], choices: [] },
      startingGold: null,
    });
  });

  it('copies the progression, so changing one class leaves the table alone', () => {
    const [fighter] = upgradePackV1(testPackV1()).entries.classes;
    fighter?.progression.asiLevels.push(20);
    expect(CLASS_DEFAULTS.fighter?.asiLevels).toEqual([4, 6, 8, 12, 14, 16, 19]);
  });
});

describe('upgradePackV2', () => {
  it('sets format 3 and keeps everything else, since format 3 only adds the spellList effect', () => {
    const v2: PackFileV2 = { ...testPack('test-book', 4), formatVersion: 2 };

    expect(upgradePackV2(v2)).toEqual(testPack('test-book', 4));
  });
});

describe('upgradeLibraryEntryV1', () => {
  it('upgrades a stored row as the pack upgrade does, keeping the row’s other fields', () => {
    const v1Rows = rowsOf(testPackV1());

    expect(v1Rows.map(upgradeLibraryEntryV1)).toEqual(libraryEntriesOf(upgradePackV2(upgradePackV1(testPackV1()))));
    expect(v1Rows.every(isLibraryEntryV1)).toBe(true);
    expect(libraryEntriesOf(testPack()).some(isLibraryEntryV1)).toBe(false);
  });

  it('keeps a homebrew row’s timestamps', () => {
    const [wand] = testPackV1('homebrew').entries.magicItems;
    if (wand === undefined) {
      throw new Error('The test pack has a magic item.');
    }
    const { id, packId, createdAt, updatedAt } = homebrewItem('wand-of-fireballs', 7);
    const row = { id, packId, type: 'magic-item' as const, entry: wand, createdAt, updatedAt };

    expect(upgradeLibraryEntryV1(row)).toEqual({ ...row, entry: { ...wand, effects: [], weapon: null, armor: null } });
  });
});
