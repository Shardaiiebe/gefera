import { describe, expect, it } from 'vitest';
import { emptyOverrides, newBuild, newCharacter, type Build } from '@/domain/character';
import type { Effect } from '@/domain/effects';
import type { Item } from '@/domain/inventory';
import { libraryOf } from '@/domain/library';
import { libraryEntriesOf, type LibraryEntry } from '@/domain/pack';
import { derive } from './derive';
import { ref, testItem, testName, testRulesPack } from './testLibrary';

const SCORES = { str: 16, dex: 14, con: 14, int: 10, wis: 10, cha: 8 };

const AC_BONUS: Effect = { kind: 'bonus', to: 'ac', value: { kind: 'fixed', value: 1 } };

function spikedShield(entries: readonly LibraryEntry[]): LibraryEntry {
  const shield = entries.find((entry) => entry.id === ref('item', 'shield').entryId);
  if (shield?.type !== 'item') {
    throw new Error('The test pack has a shield.');
  }
  const id = ref('item', 'spiked-shield').entryId;
  return { ...shield, id, entry: { ...shield.entry, id, name: 'Spiked shield', effects: [AC_BONUS] } };
}

const packEntries = libraryEntriesOf(testRulesPack());
const library = libraryOf([...packEntries, spikedShield(packEntries)], []);

function build(): Build {
  return {
    ...newBuild(SCORES),
    classes: [
      {
        class: ref('class', 'brawler'),
        subclass: null,
        levels: [{ characterLevel: 1, hitPoints: { kind: 'max' }, improvement: null }],
        spellsKnown: [],
      },
    ],
  };
}

function sheetWith(items: Item[]) {
  const character = { ...newCharacter({ id: 'brom', campaignId: 'k1', name: testName('Brom'), now: 1 }), build: build(), overrides: emptyOverrides() };
  return derive(character, library, items);
}

describe('equipped plain items', () => {
  it('apply the effects they carry, once, on top of the armour they are', () => {
    const plain = sheetWith([testItem(library, 'shield', 'brom', true)]);
    const spiked = testItem(library, 'spiked-shield', 'brom', true);
    const sheet = sheetWith([spiked]);

    expect(sheet.armorClass.value).toBe(plain.armorClass.value + 1);
    expect(sheet.features.find((feature) => feature.id === `item:${spiked.id}`)).toMatchObject({ name: 'Spiked shield' });
  });

  it('stay off the sheet while carried, and while not attuned when they need it', () => {
    const plain = sheetWith([testItem(library, 'shield', 'brom', true)]);

    expect(sheetWith([testItem(library, 'spiked-shield', 'brom')]).armorClass.value).toBe(sheetWith([]).armorClass.value);
    expect(sheetWith([testItem(library, 'spiked-shield', 'brom', true, { needsAttunement: true })]).armorClass.value).toBe(
      plain.armorClass.value,
    );
    expect(sheetWith([testItem(library, 'spiked-shield', 'brom', true, { needsAttunement: true, attuned: true })]).armorClass.value).toBe(
      plain.armorClass.value + 1,
    );
  });

  it('without effects add no feature and no warning, even when their entry is gone', () => {
    const shield = testItem(library, 'shield', 'brom', true);
    const lost = testItem(library, 'longsword', 'brom', true, { libraryRef: { packId: 'gone', entryId: 'gone:item:sword' } });
    const sheet = sheetWith([shield, lost]);

    expect(sheet.features.map((feature) => feature.id)).not.toContain(`item:${shield.id}`);
    expect(sheet.warnings).toEqual(sheetWith([shield]).warnings);
  });
});
