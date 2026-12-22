import { describe, expect, it } from 'vitest';
import { isStorableItem } from './backup';
import { newItem, type ItemValue } from './inventory';
import {
  itemFieldsFromEntry,
  pieceValue,
  pieceWeightHundredths,
  spellFromEntry,
  toolProficiencyFromEntry,
} from './libraryCopy';
import { libraryEntriesOf, libraryRefOf, type ItemEntry, type LibraryEntry, type LibraryEntryOf } from './pack';
import { testPack } from './testPacks';

const entries = libraryEntriesOf(testPack('srd-5.1'));

function entryOf<T extends LibraryEntry['type']>(type: T): LibraryEntryOf<T> {
  const found = entries.find((entry): entry is LibraryEntryOf<T> => entry.type === type);
  if (found === undefined) {
    throw new Error(`The test pack has no ${type}.`);
  }
  return found;
}

function ammunition(slug: string, weightHundredths: number, value: ItemValue, bundle: number): LibraryEntryOf<'item'> {
  const arrows = entryOf('item');
  const entry: ItemEntry = { ...arrows.entry, id: `srd-5.1:item:${slug}`, weightHundredths, value, bundle };
  return { ...arrows, id: entry.id, entry };
}

describe('spellFromEntry', () => {
  it('copies the name, level and flags, prepared, with a link back', () => {
    expect(spellFromEntry(entryOf('spell'), 's1')).toEqual({
      id: 's1',
      name: 'Fireball',
      level: 3,
      prepared: true,
      alwaysPrepared: false,
      concentration: false,
      ritual: false,
      notes: '',
      libraryRef: { packId: 'srd-5.1', entryId: 'srd-5.1:spell:fireball' },
      source: null,
      countsFor: null,
    });
  });
});

describe('toolProficiencyFromEntry', () => {
  it('copies the name and the usual ability, as proficient', () => {
    expect(toolProficiencyFromEntry(entryOf('tool'))).toEqual({
      name: "Thieves' Tools",
      proficiency: 'proficient',
      ability: 'dex',
    });
  });

  it('keeps a missing ability missing', () => {
    const tool = entryOf('tool');
    expect(toolProficiencyFromEntry({ ...tool, entry: { ...tool.entry, ability: null } }).ability).toBeNull();
  });
});

describe('pieceWeightHundredths', () => {
  it.each<[number, number, number]>([
    [100, 20, 5],
    [150, 20, 8],
    [100, 50, 2],
    [300, 1, 300],
  ])('%d hundredths for %d pieces is %d each', (weight, bundle, expected) => {
    expect(pieceWeightHundredths(weight, bundle)).toBe(expected);
  });
});

describe('pieceValue', () => {
  it.each<[ItemValue, number, ItemValue]>([
    [{ amount: 1, coin: 'gp' }, 20, { amount: 5, coin: 'cp' }],
    [{ amount: 4, coin: 'cp' }, 20, { amount: 0, coin: 'gp' }],
    [{ amount: 1, coin: 'gp' }, 50, { amount: 2, coin: 'cp' }],
    [{ amount: 1, coin: 'gp' }, 2, { amount: 5, coin: 'sp' }],
    [{ amount: 15, coin: 'gp' }, 10, { amount: 15, coin: 'sp' }],
    [{ amount: 20, coin: 'gp' }, 10, { amount: 2, coin: 'gp' }],
    [{ amount: 1, coin: 'pp' }, 4, { amount: 25, coin: 'sp' }],
    [{ amount: 3, coin: 'ep' }, 3, { amount: 5, coin: 'sp' }],
    [{ amount: 1, coin: 'sp' }, 3, { amount: 3, coin: 'cp' }],
  ])('%j for a bundle of %d is %j each', (value, bundle, expected) => {
    expect(pieceValue(value, bundle)).toEqual(expected);
  });

  it('keeps the listed value of a single item', () => {
    expect(pieceValue({ amount: 2, coin: 'pp' }, 1)).toEqual({ amount: 2, coin: 'pp' });
  });
});

describe('itemFieldsFromEntry', () => {
  it('splits a bundle into pieces: arrows (20) for 1 gp and 1 lb', () => {
    expect(itemFieldsFromEntry(entryOf('item'))).toEqual({
      name: 'Arrows',
      quantity: 20,
      weightHundredths: 5,
      value: { amount: 5, coin: 'cp' },
      notes: '',
      needsAttunement: false,
      isContainer: false,
      contentsWeightless: false,
    });
  });

  it('rounds sling bullets (20) for 4 cp and 1.5 lb to pieces of 0.08 lb worth nothing', () => {
    const fields = itemFieldsFromEntry(ammunition('sling-bullet', 150, { amount: 4, coin: 'cp' }, 20));
    expect(fields).toMatchObject({ quantity: 20, weightHundredths: 8, value: { amount: 0, coin: 'gp' } });
    expect(fields.quantity * fields.weightHundredths).toBe(160);
  });

  it('copies a tool with its weight and value', () => {
    expect(itemFieldsFromEntry(entryOf('tool'))).toEqual({
      name: "Thieves' Tools",
      quantity: 1,
      weightHundredths: 100,
      value: { amount: 25, coin: 'gp' },
      notes: '',
      needsAttunement: false,
      isContainer: false,
      contentsWeightless: false,
    });
  });

  it('copies a magic item that needs attunement, with no weight or value as 0', () => {
    expect(itemFieldsFromEntry(entryOf('magic-item'))).toEqual({
      name: 'Wand of Fireballs',
      quantity: 1,
      weightHundredths: 0,
      value: { amount: 0, coin: 'gp' },
      notes: '',
      needsAttunement: true,
      isContainer: false,
      contentsWeightless: false,
    });
  });

  it('copies the container flags of an item and a magic item', () => {
    const backpack = entryOf('item');
    const container = { ...backpack, entry: { ...backpack.entry, bundle: 1, isContainer: true, value: null } };
    const wand = entryOf('magic-item');
    const bag = { ...wand, entry: { ...wand.entry, isContainer: true, contentsWeightless: true, weightHundredths: 1_500 } };

    expect(itemFieldsFromEntry(container)).toMatchObject({ quantity: 1, isContainer: true, value: { amount: 0 } });
    expect(itemFieldsFromEntry(bag)).toMatchObject({ weightHundredths: 1_500, isContainer: true, contentsWeightless: true });
  });

  it('gives fields that make a storable item with a link back', () => {
    for (const type of ['item', 'tool', 'magic-item'] as const) {
      const entry = entryOf(type);
      const item = newItem({
        id: 'i1',
        campaignId: 'c1',
        holder: { kind: 'character', id: 'h1' },
        fields: itemFieldsFromEntry(entry),
        libraryRef: libraryRefOf(entry),
        now: 1,
      });
      expect(isStorableItem(item)).toBe(true);
      expect(item.libraryRef).toEqual({ packId: 'srd-5.1', entryId: entry.id });
    }
  });
});
