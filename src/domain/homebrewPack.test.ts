import { describe, expect, it } from 'vitest';
import type { Effect, Spellcasting } from './effects';
import { copiedHomebrewEntries, isCopyNameTaken, isEntryNameTaken, isPackNameTaken, parseHomebrewPackName } from './homebrewPack';
import { libraryOf } from './library';
import { HOMEBREW_PACK_ID, libraryEntriesOf, type FeatureEntry, type HomebrewEntry, type SubclassEntry } from './pack';
import { isStorableHomebrewEntry } from './packSchema';
import { homebrewItem, testPack } from './testPacks';

describe('parseHomebrewPackName', () => {
  it('trims the name and turns pasted tabs into spaces', () => {
    expect(parseHomebrewPackName('  My\tBrew ', [])).toEqual({ ok: true, value: 'My Brew' });
  });

  it('refuses an empty name and one over 100 characters', () => {
    expect(parseHomebrewPackName(' \u0000 ', [])).toEqual({ ok: false, issue: { kind: 'empty' } });
    expect(parseHomebrewPackName('n'.repeat(100), [])).toEqual({ ok: true, value: 'n'.repeat(100) });
    expect(parseHomebrewPackName('n'.repeat(101), [])).toEqual({ ok: false, issue: { kind: 'tooLong', max: 100 } });
  });

  it('refuses a name another pack has, trimmed and in any case', () => {
    const others = ['Homebrew', 'Our Brew'];
    expect(parseHomebrewPackName(' our brew ', others)).toEqual({ ok: false, issue: { kind: 'nameTaken' } });
    expect(parseHomebrewPackName('OUR\tBREW', others)).toEqual({ ok: false, issue: { kind: 'nameTaken' } });
    expect(parseHomebrewPackName('Our Brew 2', others)).toEqual({ ok: true, value: 'Our Brew 2' });
  });

  it('allows a pack its own name in another case, since its own name is not among the others', () => {
    expect(parseHomebrewPackName('OUR BREW', ['Homebrew'])).toEqual({ ok: true, value: 'OUR BREW' });
  });
});

describe('isPackNameTaken', () => {
  it('compares trimmed names in any case', () => {
    expect(isPackNameTaken('My Brew', [' my brew '])).toBe(true);
    expect(isPackNameTaken('My Brew', ['My Brews'])).toBe(false);
    expect(isPackNameTaken('My Brew', [])).toBe(false);
  });
});

function slugs(...made: string[]): () => string {
  const queue = [...made];
  return () => queue.shift() ?? 'spare';
}

const OURS = 'homebrew-ours';

function rowsOf(packId: string): HomebrewEntry[] {
  return libraryEntriesOf(testPack(packId)).map((entry) => ({ ...entry, createdAt: 1, updatedAt: 1 }));
}

function typed<T extends HomebrewEntry['type']>(rows: readonly HomebrewEntry[], type: T): Extract<HomebrewEntry, { type: T }> {
  const found = rows.find((row): row is Extract<HomebrewEntry, { type: T }> => row.type === type);
  if (found === undefined) {
    throw new Error(`The test pack has a ${type}.`);
  }
  return found;
}

function featureRow(packId: string, slug: string, patch: Partial<FeatureEntry>): HomebrewEntry {
  const base = typed(rowsOf(packId), 'feature');
  const id = `${packId}:feature:${slug}`;
  return { ...base, id, entry: { ...base.entry, id, ...patch } };
}

function subclassRow(packId: string, slug: string, patch: Partial<SubclassEntry>): HomebrewEntry {
  const base = typed(rowsOf(packId), 'subclass');
  const id = `${packId}:subclass:${slug}`;
  return { ...base, id, entry: { ...base.entry, id, ...patch } };
}

describe('isEntryNameTaken', () => {
  const lantern = homebrewItem('lantern', 1, { name: 'Lantern' }, OURS);

  it('finds another entry of the type in the pack with the trimmed name in any case', () => {
    const twin = homebrewItem('twin', 1, { name: ' LANTERN ' }, OURS);
    expect(isEntryNameTaken(lantern, [lantern, twin])).toBe(true);
    expect(isEntryNameTaken(lantern, [lantern, homebrewItem('lamp', 1, { name: 'Lamp' }, OURS)])).toBe(false);
  });

  it('lets an entry keep its own name and the name of one in another pack or of another type', () => {
    const rows = rowsOf(OURS);
    const spell = typed(rows, 'spell');
    expect(isEntryNameTaken(lantern, [lantern])).toBe(false);
    expect(isEntryNameTaken(lantern, [homebrewItem('lantern', 1, { name: 'Lantern' }, 'homebrew-theirs')])).toBe(false);
    expect(isEntryNameTaken({ ...spell, entry: { ...spell.entry, name: 'Lantern' } }, [lantern])).toBe(false);
  });

  it('compares features of the same owner, level and parent only', () => {
    const improvement = (slug: string, patch: Partial<FeatureEntry>) =>
      featureRow(OURS, slug, { name: 'Ability Score Improvement', owner: { type: 'class', slug: 'fighter' }, level: 4, parent: null, ...patch });
    const atFour = improvement('asi', {});
    expect(isEntryNameTaken(atFour, [improvement('asi-2', {})])).toBe(true);
    expect(isEntryNameTaken(atFour, [improvement('asi-3', { level: 8 })])).toBe(false);
    expect(isEntryNameTaken(atFour, [improvement('asi-4', { owner: { type: 'class', slug: 'wizard' } })])).toBe(false);
    expect(isEntryNameTaken(atFour, [improvement('asi-5', { owner: { type: 'subclass', slug: 'fighter' } })])).toBe(false);
    expect(isEntryNameTaken(atFour, [improvement('asi-6', { parent: 'feats' })])).toBe(false);
    const option = (slug: string, parent: string) => improvement(slug, { name: 'Flame', parent });
    expect(isEntryNameTaken(option('flame', 'arts'), [option('flame-2', 'arts')])).toBe(true);
    expect(isEntryNameTaken(option('flame', 'arts'), [option('flame-3', 'styles')])).toBe(false);
    const racial = (slug: string) => featureRow(OURS, slug, { name: 'Trance', owner: { type: 'race', slug: 'elf' }, level: null, parent: null });
    expect(isEntryNameTaken(racial('trance'), [racial('trance-2')])).toBe(true);
  });

  it('compares subclasses of the same class and subraces of the same parent only', () => {
    const rows = rowsOf(OURS);
    const subclass = typed(rows, 'subclass');
    const subrace = typed(rows, 'subrace');
    const subclassOf = (id: string, owner: string) => ({ ...subclass, id, entry: { ...subclass.entry, id, name: 'Ash', class: owner } });
    const subraceOf = (id: string, parent: { type: 'race' | 'subrace'; slug: string }) => ({ ...subrace, id, entry: { ...subrace.entry, id, name: 'Ash', parent } });
    expect(isEntryNameTaken(subclassOf('a', 'fighter'), [subclassOf('b', 'fighter')])).toBe(true);
    expect(isEntryNameTaken(subclassOf('a', 'fighter'), [subclassOf('b', 'wizard')])).toBe(false);
    expect(isEntryNameTaken(subraceOf('a', { type: 'race', slug: 'elf' }), [subraceOf('b', { type: 'race', slug: 'elf' })])).toBe(true);
    expect(isEntryNameTaken(subraceOf('a', { type: 'race', slug: 'elf' }), [subraceOf('b', { type: 'subrace', slug: 'elf' })])).toBe(false);
  });
});

describe('isCopyNameTaken', () => {
  const copiesOf = (row: HomebrewEntry, packRows: readonly HomebrewEntry[]) =>
    copiedHomebrewEntries(row, packRows, OURS, slugs('copy-1', 'copy-2', 'copy-3', 'copy-4'), 9);
  const lantern = homebrewItem('lantern', 1, { name: 'Lantern' });
  const lanternCopies = copiesOf(lantern, [lantern]);

  it('refuses a copy whose name its type already has in the target pack, trimmed and in any case', () => {
    expect(isCopyNameTaken(lanternCopies, [homebrewItem('lamp', 1, { name: 'Lantern' }, OURS)])).toBe(true);
    expect(isCopyNameTaken(lanternCopies, [homebrewItem('lamp', 1, { name: ' LANTERN ' }, OURS)])).toBe(true);
    expect(isCopyNameTaken(lanternCopies, [homebrewItem('lamp', 1, { name: 'Lamp' }, OURS)])).toBe(false);
  });

  it('lets a copy have the name of one in another pack or of another type', () => {
    const spell = typed(rowsOf(OURS), 'spell');
    expect(isCopyNameTaken(lanternCopies, [homebrewItem('lamp', 1, { name: 'Lantern' }, 'homebrew-theirs')])).toBe(false);
    expect(isCopyNameTaken(lanternCopies, [{ ...spell, entry: { ...spell.entry, name: 'Lantern' } }])).toBe(false);
  });

  it('checks the features a copy takes along, which belong to the copy and not to a same-named feature of another owner or level', () => {
    const rows = rowsOf(HOMEBREW_PACK_ID);
    const copies = copiesOf(typed(rows, 'class'), rows.filter((row) => row.type !== 'subclass'));
    const secondWind = (patch: Partial<FeatureEntry>) => featureRow(OURS, 'wind', patch);
    expect(copies.map((row) => [row.type, row.type === 'feature' ? row.entry.owner.slug : null])).toEqual([
      ['class', null],
      ['feature', 'copy-1'],
    ]);
    expect(isCopyNameTaken(copies, [secondWind({})])).toBe(false);
    expect(isCopyNameTaken(copies, [secondWind({ owner: { type: 'class', slug: 'copy-1' }, level: 2 })])).toBe(false);
    expect(isCopyNameTaken(copies, [secondWind({ owner: { type: 'class', slug: 'copy-1' } })])).toBe(true);
  });

  it('lets a class take its subclasses into a pack with a same-named subclass of another class', () => {
    const rows = rowsOf(HOMEBREW_PACK_ID);
    const copies = copiesOf(typed(rows, 'class'), rows);
    const fighter = typed(rowsOf(OURS), 'class');
    expect(copies.map((row) => row.type)).toEqual(['class', 'feature', 'subclass']);
    expect(isCopyNameTaken(copies, [subclassRow(OURS, 'champion', {})])).toBe(false);
    expect(isCopyNameTaken(copies, [{ ...fighter, entry: { ...fighter.entry, name: ' fighter' } }])).toBe(true);
  });
});

describe('copiedHomebrewEntries', () => {
  it('puts the same content under a new id in the target pack, made now', () => {
    const original = homebrewItem('lantern', 5, { rarity: 'rare' });

    const [copy, ...more] = copiedHomebrewEntries(original, [original], OURS, slugs('f00d'), 9);

    expect(more).toEqual([]);
    expect(copy).toEqual({
      ...original,
      id: 'homebrew-ours:magic-item:f00d',
      packId: 'homebrew-ours',
      entry: { ...original.entry, id: 'homebrew-ours:magic-item:f00d' },
      createdAt: 9,
      updatedAt: 9,
    });
    expect(isStorableHomebrewEntry(copy)).toBe(true);
    expect(original.id).toBe('homebrew:magic-item:lantern');
  });

  it("takes a class's features of its own pack along, options and level features, pointing at the copy", () => {
    const rows = rowsOf(HOMEBREW_PACK_ID);
    const fighter = typed(rows, 'class');
    const surge: Effect = {
      kind: 'resource',
      id: 'surge',
      name: 'Surge',
      max: { kind: 'fixed', value: 1 },
      recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null },
    };
    const owner: HomebrewEntry = { ...fighter, entry: { ...fighter.entry, effects: [surge, { kind: 'feature', feature: 'styles' }] } };
    const secondWind = featureRow(HOMEBREW_PACK_ID, 'second-wind', {
      effects: [
        { kind: 'action', type: 'bonus', uses: 'fighter#surge', starts: 'styles#steady', unlessState: '#winded' },
        { kind: 'state', id: 'winded', name: 'Winded', within: 'fighter#guard' },
        { kind: 'stateChange', of: 'elf#trance', lasts: '1 hour' },
        { kind: 'action', type: 'action', slot: 1, bringsUp: 'styles#defender' },
        { kind: 'action', type: 'action', bringsUp: '#winded' },
      ],
    });
    const styles = featureRow(HOMEBREW_PACK_ID, 'styles', {
      name: 'Fighting Style',
      effects: [
        { kind: 'choose', id: 'option', count: { kind: 'fixed', value: 1 }, of: { type: 'feature', from: 'children' } },
        { kind: 'state', id: 'steady', name: 'Steady' },
      ],
    });
    const archery = featureRow(HOMEBREW_PACK_ID, 'archery', {
      name: 'Archery',
      parent: 'styles',
      requires: { features: ['second-wind', 'dueling'] },
      replaces: ['styles', 'Rage'],
    });
    const elsewhere = featureRow('homebrew-theirs', 'dueling', { name: 'Dueling', parent: 'styles' });
    const trance = featureRow(HOMEBREW_PACK_ID, 'trance', { name: 'Trance', owner: { type: 'race', slug: 'elf' }, level: null });
    const others = rows.filter((row) => row.type !== 'class' && row.type !== 'subclass' && row.type !== 'feature');
    const packRows = [...others, owner, secondWind, styles, archery, trance];

    const copies = copiedHomebrewEntries(owner, [...packRows, elsewhere], OURS, slugs('fighter-2', 'wind-2', 'styles-2', 'archery-2'), 9);

    expect(copies.map((row) => row.id)).toEqual([`${OURS}:class:fighter-2`, `${OURS}:feature:wind-2`, `${OURS}:feature:styles-2`, `${OURS}:feature:archery-2`]);
    expect(copies.every((row) => isStorableHomebrewEntry(row) && row.packId === OURS && row.createdAt === 9)).toBe(true);
    const [copy, wind, style, arch] = copies;
    expect(copy.entry.effects).toEqual([surge, { kind: 'feature', feature: 'styles-2' }]);
    expect(wind?.entry.effects).toEqual([
      { kind: 'action', type: 'bonus', uses: 'fighter-2#surge', starts: 'styles-2#steady', unlessState: '#winded' },
      { kind: 'state', id: 'winded', name: 'Winded', within: 'fighter-2#guard' },
      { kind: 'stateChange', of: 'elf#trance', lasts: '1 hour' },
      { kind: 'action', type: 'action', slot: 1, bringsUp: 'styles-2#defender' },
      { kind: 'action', type: 'action', bringsUp: '#winded' },
    ]);
    expect(style?.entry.effects).toEqual(styles.entry.effects);
    expect(arch?.type === 'feature' ? arch.entry : null).toMatchObject({
      owner: { type: 'class', slug: 'fighter-2' },
      parent: 'styles-2',
      requires: { features: ['wind-2', 'dueling'] },
      replaces: ['styles-2', 'Rage'],
    });

    const library = libraryOf(copies, []);
    const option = library.bySlug('feature', 'styles-2');
    expect(library.featuresOf({ type: 'class', slug: 'fighter-2' }).map((row) => row.entry.name)).toEqual(['Second Wind', 'Fighting Style', 'Archery']);
    expect(option === undefined ? [] : library.childrenOf(option).map((row) => row.entry.name)).toEqual(['Archery']);
  });

  it("points a creature rule's companion and a companion's state at the copy", () => {
    const rows = rowsOf(HOMEBREW_PACK_ID);
    const fighter = typed(rows, 'class');
    const hound: Effect = { kind: 'companion', id: 'hound', name: 'Hound', role: 'companion', creatures: { types: ['beast'] }, state: 'bond#bonded' };
    const owner: HomebrewEntry = { ...fighter, entry: { ...fighter.entry, effects: [hound] } };
    const bond = featureRow(HOMEBREW_PACK_ID, 'bond', {
      effects: [
        { kind: 'state', id: 'bonded', name: 'Bonded' },
        { kind: 'creatureRule', on: 'fighter#hound', rule: 'attacksPerAction', count: 2 },
        { kind: 'creatureRule', on: 'find-familiar#familiar', rule: 'noAttacks' },
      ],
    });
    const others = rows.filter((row) => row.type !== 'class' && row.type !== 'subclass' && row.type !== 'feature');

    const [copy, feature] = copiedHomebrewEntries(owner, [...others, owner, bond], OURS, slugs('fighter-2', 'bond-2'), 9);

    expect(copy.entry.effects).toEqual([{ ...hound, state: 'bond-2#bonded' }]);
    expect(feature?.entry.effects).toEqual([
      { kind: 'state', id: 'bonded', name: 'Bonded' },
      { kind: 'creatureRule', on: 'fighter-2#hound', rule: 'attacksPerAction', count: 2 },
      { kind: 'creatureRule', on: 'find-familiar#familiar', rule: 'noAttacks' },
    ]);
  });

  it("takes a class's subclasses of its own pack along with their features, belonging to the copies", () => {
    const rows = rowsOf(HOMEBREW_PACK_ID);
    const fighter = typed(rows, 'class');
    const champion = typed(rows, 'subclass');
    const surge: Effect = {
      kind: 'resource',
      id: 'surge',
      name: 'Surge',
      max: { kind: 'fixed', value: 1 },
      recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null },
    };
    const owner: HomebrewEntry = { ...fighter, entry: { ...fighter.entry, effects: [surge] } };
    const action: Effect = { kind: 'action', type: 'bonus', uses: 'fighter#surge' };
    const subclass: HomebrewEntry = { ...champion, entry: { ...champion.entry, effects: [action] } };
    const otherClass = subclassRow(HOMEBREW_PACK_ID, 'thief', { name: 'Thief', class: 'rogue' });
    const otherPack = subclassRow('homebrew-theirs', 'knight', { name: 'Knight' });
    const secondWind = featureRow(HOMEBREW_PACK_ID, 'second-wind', {});
    const critical = featureRow(HOMEBREW_PACK_ID, 'critical', {
      name: 'Improved Critical',
      owner: { type: 'subclass', slug: 'champion' },
      level: 3,
      requires: { features: ['second-wind'] },
      effects: [{ kind: 'action', type: 'bonus', uses: 'fighter#surge', starts: 'critical#keen' }],
    });
    const packRows = [owner, secondWind, subclass, critical, otherClass, otherPack];

    const copies = copiedHomebrewEntries(owner, packRows, OURS, slugs('fighter-2', 'wind-2', 'champion-2', 'critical-2'), 9);

    expect(copies.map((row) => row.id)).toEqual([
      `${OURS}:class:fighter-2`,
      `${OURS}:feature:wind-2`,
      `${OURS}:subclass:champion-2`,
      `${OURS}:feature:critical-2`,
    ]);
    expect(copies.every((row) => isStorableHomebrewEntry(row) && row.packId === OURS && row.createdAt === 9)).toBe(true);
    const [, , champion2, critical2] = copies;
    expect(champion2?.type === 'subclass' ? champion2.entry : null).toMatchObject({
      class: 'fighter-2',
      effects: [{ kind: 'action', type: 'bonus', uses: 'fighter-2#surge' }],
    });
    expect(critical2?.type === 'feature' ? critical2.entry : null).toMatchObject({
      owner: { type: 'subclass', slug: 'champion-2' },
      requires: { features: ['wind-2'] },
      effects: [{ kind: 'action', type: 'bonus', uses: 'fighter-2#surge', starts: 'critical-2#keen' }],
    });
    expect(libraryOf(copies, []).featuresOf({ type: 'subclass', slug: 'champion-2' }).map((row) => row.entry.name)).toEqual(['Improved Critical']);
  });

  it('copies a subclass alone under its original class', () => {
    const rows = rowsOf(HOMEBREW_PACK_ID);
    const champion = typed(rows, 'subclass');
    const critical = featureRow(HOMEBREW_PACK_ID, 'critical', { owner: { type: 'subclass', slug: 'champion' }, level: 3 });

    const copies = copiedHomebrewEntries(champion, [...rows, critical], OURS, slugs('champion-2', 'critical-2'), 9);

    const ownerOf = (row: HomebrewEntry) => (row.type === 'subclass' ? row.entry.class : row.type === 'feature' ? row.entry.owner : null);
    expect(copies.map((row) => [row.id, ownerOf(row)])).toEqual([
      [`${OURS}:subclass:champion-2`, 'fighter'],
      [`${OURS}:feature:critical-2`, { type: 'subclass', slug: 'champion-2' }],
    ]);
  });

  it("keeps a class's spell list on the original, which its spells name", () => {
    const rows = rowsOf(HOMEBREW_PACK_ID);
    const fighter = typed(rows, 'class');
    const champion = typed(rows, 'subclass');
    const spellcasting: Spellcasting = {
      ability: 'int',
      factor: 'full',
      startsAt: 1,
      list: 'fighter',
      cantripsKnown: null,
      spellsKnown: null,
      prepares: null,
      ritual: false,
      focus: null,
    };
    const caster: HomebrewEntry = { ...fighter, entry: { ...fighter.entry, progression: { ...fighter.entry.progression, spellcasting } } };
    const subclass: HomebrewEntry = { ...champion, entry: { ...champion.entry, spellcasting } };

    const copies = copiedHomebrewEntries(caster, [caster, subclass], OURS, slugs('fighter-2', 'champion-2'), 9);

    const listOf = (row: HomebrewEntry) =>
      row.type === 'class' ? row.entry.progression.spellcasting?.list : row.type === 'subclass' ? row.entry.spellcasting?.list : null;
    expect(copies.map(listOf)).toEqual(['fighter', 'fighter']);
  });

  it("takes a race's traits along, and leaves its subraces with the original", () => {
    const rows = rowsOf(HOMEBREW_PACK_ID);
    const trance = featureRow(HOMEBREW_PACK_ID, 'trance', { name: 'Trance', owner: { type: 'race', slug: 'elf' }, level: null });

    const copies = copiedHomebrewEntries(typed(rows, 'race'), [...rows, trance], OURS, slugs('elf-2', 'trance-2'), 9);

    expect(copies.map((row) => [row.id, row.type === 'feature' ? row.entry.owner : null])).toEqual([
      [`${OURS}:race:elf-2`, null],
      [`${OURS}:feature:trance-2`, { type: 'race', slug: 'elf-2' }],
    ]);
  });
});
