import { describe, expect, it } from 'vitest';
import { homebrewEntryId, libraryEntriesOf, type LibraryEntry, type LibraryEntryOf } from '../pack';
import { testPack } from '../testPacks';
import { blankClassForm } from './class';
import { featureFormAt } from './feature';
import { blankSubclassForm } from './subclass';
import { levelRows, subclassClassOffers } from './owners';
import { parseHomebrewForm, type EditableHomebrewEntry, type HomebrewForm } from '.';

const PACK = 'homebrew-mine';

function made(form: HomebrewForm, slug: string): EditableHomebrewEntry {
  const result = parseHomebrewForm(form, { id: homebrewEntryId(PACK, form.type, slug), packId: PACK, createdAt: 1, updatedAt: 1 });
  if (!result.ok) {
    throw new Error(`The form did not parse: ${JSON.stringify(result)}`);
  }
  return result.entry;
}

const knight = made(
  {
    ...blankClassForm(),
    name: 'Ember Knight',
    subclassTitle: 'Ember Order',
    subclassLevel: '2',
    asiLevels: [4, 8],
    spellcasting: { ...blankClassForm().spellcasting, ability: 'cha', factor: 'half', startsAt: '2', known: [{ level: '2', value: '2' }] },
  },
  'ember-knight',
);
const feature = (slug: string, name: string, level: number, owner: { type: 'class' | 'subclass'; slug: string }) =>
  made({ ...featureFormAt(owner, level), name }, slug);

describe('levelRows', () => {
  it('lists each level from 1 to 20 with its features in name order and the milestones of the class', () => {
    const entries: LibraryEntry[] = [
      knight,
      feature('spark', 'Spark', 1, { type: 'class', slug: 'ember-knight' }),
      feature('ash-step', 'Ash Step', 1, { type: 'class', slug: 'ember-knight' }),
      feature('glow', 'Glow', 4, { type: 'class', slug: 'ember-knight' }),
      feature('other', 'Other', 1, { type: 'class', slug: 'fighter' }),
    ];
    if (knight.type !== 'class') {
      throw new Error('Not a class.');
    }
    const rows = levelRows(knight, entries);

    expect(rows).toHaveLength(20);
    expect(rows[0]?.features.map((each) => each.entry.name)).toEqual(['Ash Step', 'Spark']);
    expect(rows[1]?.milestones).toEqual([{ kind: 'subclass', title: 'Ember Order' }, { kind: 'spellcasting' }]);
    expect(rows[3]).toMatchObject({ level: 4, milestones: [{ kind: 'improvement' }] });
    expect(rows[3]?.features.map((each) => each.entry.name)).toEqual(['Glow']);
    expect(rows[19]).toEqual({ level: 20, features: [], milestones: [] });
  });

  it('gives a subclass its own features and its spellcasting start only', () => {
    const order = made(
      {
        ...blankSubclassForm(),
        name: 'Ash',
        class: 'ember-knight',
        spellcasting: { ...blankSubclassForm().spellcasting, ability: 'int', known: [{ level: '3', value: '3' }] },
      },
      'ash',
    );
    if (order.type !== 'subclass') {
      throw new Error('Not a subclass.');
    }
    const rows = levelRows(order, [order, feature('cinders', 'Cinders', 3, { type: 'subclass', slug: 'ash' })]);

    expect(rows[2]).toMatchObject({ level: 3, milestones: [{ kind: 'spellcasting' }] });
    expect(rows[2]?.features.map((each) => each.entry.name)).toEqual(['Cinders']);
    expect(rows.flatMap((row) => row.milestones)).toEqual([{ kind: 'spellcasting' }]);
  });
});

describe('subclassClassOffers', () => {
  it('offers each class slug once, from any pack', () => {
    const entries = [...libraryEntriesOf(testPack('one')), ...libraryEntriesOf(testPack('two')), knight];
    const offers = subclassClassOffers(entries);
    const offered = entries.filter(offers);
    const classes = entries.filter((entry): entry is LibraryEntryOf<'class'> => entry.type === 'class');

    expect(offered.every((entry) => entry.type === 'class')).toBe(true);
    expect(offered).toContain(knight);
    expect(new Set(offered.map((entry) => entry.id.split(':').at(-1))).size).toBe(offered.length);
    expect(offered.length).toBe(new Set(classes.map((entry) => entry.id.split(':').at(-1))).size);
  });
});
