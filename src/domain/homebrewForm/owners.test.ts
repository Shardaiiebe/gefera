import { describe, expect, it } from 'vitest';
import type { Effect } from '../effects';
import type { EntryBase, FeatureEntry, LibraryEntry, SubraceEntry } from '../pack';
import { descendantsOf, isOtherBackgroundFeature, optionOfOffer, parentOffer, replaceableAbove } from './owners';

const PACK = 'homebrew-mine';

function base(slug: string, name: string, type: string, effects: Effect[] = []): EntryBase {
  return {
    id: `${PACK}:${type}:${slug}`,
    name,
    edition: '2014',
    source: { book: 'Homebrew', page: null },
    facts: [],
    text: [],
    rule: null,
    effects,
  };
}

function race(slug: string, effects: Effect[] = []): LibraryEntry {
  return { id: `${PACK}:race:${slug}`, packId: PACK, type: 'race', entry: { ...base(slug, slug, 'race', effects), size: null } };
}

function subrace(slug: string, parent: SubraceEntry['parent'], effects: Effect[] = []): LibraryEntry {
  return {
    id: `${PACK}:subrace:${slug}`,
    packId: PACK,
    type: 'subrace',
    entry: { ...base(slug, slug, 'subrace', effects), parent, size: null },
  };
}

function feature(slug: string, name: string, owner: FeatureEntry['owner'], parent: string | null = null): LibraryEntry {
  return {
    id: `${PACK}:feature:${slug}`,
    packId: PACK,
    type: 'feature',
    entry: { ...base(slug, name, 'feature'), owner, level: null, parent, requires: null },
  };
}

const note: Effect = { kind: 'note', label: 'Glow', perLevel: ['Sheds light.'] };
const grant: Effect = { kind: 'feature', feature: 'ember-sight' };

// A ← B ← C: subrace B under subrace A, C under B.
const entries: LibraryEntry[] = [
  race('emberkin', [note]),
  subrace('a', { type: 'race', slug: 'emberkin' }),
  subrace('b', { type: 'subrace', slug: 'a' }, [grant]),
  subrace('c', { type: 'subrace', slug: 'b' }),
  subrace('other', { type: 'race', slug: 'emberkin' }),
  feature('warm-blood', 'Warm Blood', { type: 'race', slug: 'emberkin' }),
  feature('ash-skin', 'Ash Skin', { type: 'subrace', slug: 'a' }),
  feature('warm-blood-b', 'Warm Blood', { type: 'subrace', slug: 'b' }),
  feature('soot-step', 'Soot Step', { type: 'subrace', slug: 'b' }),
  feature('style', 'Style', { type: 'class', slug: 'fighter' }),
  feature('style-a', 'Style A', { type: 'class', slug: 'fighter' }, 'style'),
  feature('style-a-1', 'Style A 1', { type: 'class', slug: 'fighter' }, 'style-a'),
  feature('contacts', 'Contacts', { type: 'background', slug: 'smith' }),
  feature('shelter', 'Shelter', { type: 'background', slug: 'acolyte' }),
];

const byType = (type: LibraryEntry['type']) => entries.filter((entry) => entry.type === type);
const slugs = (list: readonly LibraryEntry[]) => list.map((entry) => entry.id.slice(entry.id.lastIndexOf(':') + 1));

describe('descendantsOf', () => {
  it('finds every subrace below a subrace, however deep', () => {
    expect(descendantsOf(entries, 'subrace', 'a')).toEqual(new Set(['b', 'c']));
    expect(descendantsOf(entries, 'subrace', 'c')).toEqual(new Set());
  });

  it('finds every option below a feature, however deep', () => {
    expect(descendantsOf(entries, 'feature', 'style')).toEqual(new Set(['style-a', 'style-a-1']));
  });

  it('stops on a loop', () => {
    const loop = [subrace('x', { type: 'subrace', slug: 'y' }), subrace('y', { type: 'subrace', slug: 'x' })];
    expect(descendantsOf(loop, 'subrace', 'x')).toEqual(new Set(['y']));
  });
});

describe('parentOffer', () => {
  it('offers races and the subraces that are neither the subrace itself nor below it', () => {
    const offered = parentOffer(entries, 'a');
    expect(slugs(entries.filter(offered))).toEqual(['emberkin', 'other']);
    expect(slugs(byType('subrace').filter(parentOffer(entries, 'c')))).toEqual(['a', 'b', 'other']);
  });
});

describe('optionOfOffer', () => {
  it('offers the features of the same owner that are neither the feature itself nor below it', () => {
    const fighter = { type: 'class', slug: 'fighter' } as const;
    expect(slugs(entries.filter(optionOfOffer(entries, fighter, 'style')))).toEqual([]);
    expect(slugs(entries.filter(optionOfOffer(entries, fighter, 'style-a-1')))).toEqual(['style', 'style-a']);
  });
});

describe('isOtherBackgroundFeature', () => {
  it('offers the features of every other background', () => {
    expect(slugs(entries.filter((entry) => isOtherBackgroundFeature(entry, 'smith')))).toEqual(['shelter']);
    expect(slugs(entries.filter((entry) => isOtherBackgroundFeature(entry, 'drover')))).toEqual(['contacts', 'shelter']);
  });
});

describe('replaceableAbove', () => {
  const none = { effects: [], features: [] };

  it('gives the effect kinds and traits of every level up to the race, the race first and each name once', () => {
    expect(replaceableAbove(entries, PACK, { type: 'subrace', slug: 'b' }, none)).toEqual({
      kinds: ['feature', 'note'],
      traits: ['Warm Blood', 'Ash Skin', 'Soot Step'],
    });
    expect(replaceableAbove(entries, PACK, { type: 'race', slug: 'emberkin' }, none)).toEqual({ kinds: ['note'], traits: ['Warm Blood'] });
  });

  it('keeps what the subrace replaces already, also when no level above has it any more', () => {
    expect(replaceableAbove(entries, PACK, { type: 'race', slug: 'emberkin' }, { effects: ['speed'], features: ['Old Trait'] })).toEqual({
      kinds: ['speed', 'note'],
      traits: ['Old Trait', 'Warm Blood'],
    });
  });

  it('stops at a loop or a missing entry', () => {
    const loop = [subrace('x', { type: 'subrace', slug: 'y' }, [note]), subrace('y', { type: 'subrace', slug: 'x' })];
    expect(replaceableAbove(loop, PACK, { type: 'subrace', slug: 'x' }, none)).toEqual({ kinds: ['note'], traits: [] });
    expect(replaceableAbove(entries, PACK, { type: 'subrace', slug: 'gone' }, none)).toEqual({ kinds: [], traits: [] });
  });
});
