import { describe, expect, it } from 'vitest';
import { entriesUnderRules, inLookupOrder, libraryOf, slugOf, slugOfId, subraceChain, subraceLevels, subracesUnder } from './library';
import { libraryEntriesOf, type LibraryEntry, type LibraryEntryOf } from './pack';
import { testPack } from './testPacks';

const core = libraryEntriesOf(testPack('srd-5.1'));
const other = libraryEntriesOf(testPack('other-pack', 2));

function feature(entries: readonly LibraryEntry[]): LibraryEntryOf<'feature'> {
  const found = entries.find((entry) => entry.type === 'feature');
  if (found === undefined) {
    throw new Error('The test pack has a feature.');
  }
  return found;
}

describe('libraryOf', () => {
  it('finds an entry by its reference and by type and slug', () => {
    const library = libraryOf(core, []);
    const fireball = library.bySlug('spell', 'fireball');

    expect(fireball?.id).toBe('srd-5.1:spell:fireball');
    expect(library.get({ packId: 'srd-5.1', entryId: 'srd-5.1:spell:fireball' })).toBe(fireball);
    expect(library.bySlug('spell', 'missing')).toBeUndefined();
    expect(library.get({ packId: 'srd-5.1', entryId: 'srd-5.1:spell:missing' })).toBeUndefined();
  });

  it('finds a creature by its slug, in the core rules first', () => {
    const wolf = libraryOf([...other, ...core], []).bySlug('creature', 'wolf');

    expect(wolf?.id).toBe('srd-5.1:creature:wolf');
    expect(wolf?.entry.challenge).toBe('1/4');
    expect(libraryOf(other, []).bySlug('creature', 'wolf')?.packId).toBe('other-pack');
    expect(libraryOf(core, []).bySlug('creature', 'imp')).toBeUndefined();
  });

  it('resolves a slug in the core rules first, then in pack order', () => {
    expect(libraryOf([...other, ...core], []).bySlug('spell', 'fireball')?.packId).toBe('srd-5.1');
    const second = libraryEntriesOf(testPack('second-pack'));
    expect(libraryOf([...other, ...second], []).bySlug('spell', 'fireball')?.packId).toBe('other-pack');
  });

  it("resolves a slug in the Player's Handbook before the other packs", () => {
    const phb = libraryEntriesOf(testPack('phb-2014'));

    expect(libraryOf([...other, ...phb], []).bySlug('spell', 'fireball')?.packId).toBe('phb-2014');
    expect(libraryOf([...other, ...phb, ...core], []).bySlug('spell', 'fireball')?.packId).toBe('srd-5.1');
  });

  it('leaves out entries tied to an optional rule that is off', () => {
    const tied = feature(core);
    const withRule = [...core.filter((entry) => entry !== tied), { ...tied, entry: { ...tied.entry, rule: 'srd-5.1:rule:feats' } }];

    expect(libraryOf(withRule, []).bySlug('feature', 'second-wind')).toBeUndefined();
    expect(libraryOf(withRule, ['srd-5.1:rule:feats']).bySlug('feature', 'second-wind')?.id).toBe(tied.id);
  });

  it('says whether a rule is on, no rule counting as on', () => {
    const library = libraryOf(core, ['srd-5.1:rule:feats']);

    expect(library.ruleOn(null)).toBe(true);
    expect(library.ruleOn('srd-5.1:rule:feats')).toBe(true);
    expect(library.ruleOn('srd-5.1:rule:flanking')).toBe(false);
  });
});

describe('inLookupOrder', () => {
  it("puts the core rules first, then the Player's Handbook, then the other packs in their order", () => {
    const phb = libraryEntriesOf(testPack('phb-2014'));
    const second = libraryEntriesOf(testPack('second-pack'));

    expect(inLookupOrder([...other, ...phb, ...second, ...core])).toEqual([...core, ...phb, ...other, ...second]);
  });
});

describe('entriesUnderRules', () => {
  const feats = 'srd-5.1:rule:feats';
  const flanking = 'srd-5.1:rule:flanking';
  const ruled = <T extends LibraryEntry>(entry: T, rule: string | null): T => ({ ...entry, entry: { ...entry.entry, rule } });
  const grappler = core.find((entry): entry is LibraryEntryOf<'feat'> => entry.type === 'feat');
  if (grappler === undefined) {
    throw new Error('The test pack has a feat.');
  }
  const ofFeat = (slug: string, rule: string, owner: string): LibraryEntryOf<'feature'> => {
    const base = feature(core);
    const id = `srd-5.1:feature:${slug}`;
    return { ...base, id, entry: { ...base.entry, id, rule, owner: { type: 'feat', slug: owner } } };
  };
  const ids = (entries: readonly LibraryEntry[], rules: readonly string[]) => entriesUnderRules(entries, rules).map((entry) => entry.id);

  it("keeps a feat and its features under the feat's rule while the rule is off", () => {
    const entries = [ruled(grappler, feats), ofFeat('grappler-hold', feats, 'grappler'), ruled(feature(core), feats)];

    expect(ids(entries, [])).toEqual([grappler.id, 'srd-5.1:feature:grappler-hold']);
    expect(ids(entries, [feats])).toEqual(entries.map((entry) => entry.id));
  });

  it("leaves out a feat's feature under another rule that is off, or of a feat under another rule", () => {
    const entries = [ruled(grappler, feats), ofFeat('flanking-hold', flanking, 'grappler'), ofFeat('stray', feats, 'other-feat')];

    expect(ids(entries, [])).toEqual([grappler.id]);
    expect(ids(entries, [flanking])).toEqual([grappler.id, 'srd-5.1:feature:flanking-hold']);
  });

  it('leaves out a feat and its features under a pack rule that is off', () => {
    const packRule = 'test-book:rule:optional-feats';
    const entries = [ruled(grappler, packRule), ofFeat('grappler-hold', packRule, 'grappler')];

    expect(ids(entries, [])).toEqual([]);
    expect(ids(entries, [packRule])).toEqual([grappler.id, 'srd-5.1:feature:grappler-hold']);
  });

  it('lists the features of an owner by level and the children of a parent', () => {
    const secondWind = feature(core);
    const later = { ...secondWind, id: 'srd-5.1:feature:action-surge', entry: { ...secondWind.entry, id: 'srd-5.1:feature:action-surge', level: 2 } };
    const style = { ...secondWind, id: 'srd-5.1:feature:style', entry: { ...secondWind.entry, id: 'srd-5.1:feature:style', level: 1, parent: 'second-wind' } };
    const library = libraryOf([later, style, secondWind], []);

    expect(library.featuresOf({ type: 'class', slug: 'fighter' }).map((entry) => entry.id)).toEqual([
      'srd-5.1:feature:style',
      'srd-5.1:feature:second-wind',
      'srd-5.1:feature:action-surge',
    ]);
    expect(library.featuresOf({ type: 'class', slug: 'wizard' })).toEqual([]);
    expect(library.childrenOf(secondWind).map((entry) => entry.id)).toEqual(['srd-5.1:feature:style']);
    expect(library.childrenOf(later)).toEqual([]);
  });
});

describe('subraceChain and subracesUnder', () => {
  const highElf = core.find((entry): entry is LibraryEntryOf<'subrace'> => entry.type === 'subrace');
  if (highElf === undefined) {
    throw new Error('The test pack has a subrace.');
  }
  const under = (slug: string, parent: LibraryEntryOf<'subrace'>['entry']['parent']): LibraryEntryOf<'subrace'> => {
    const id = `srd-5.1:subrace:${slug}`;
    return { ...highElf, id, entry: { ...highElf.entry, id, parent } };
  };
  const starlitElf = under('starlit-elf', { type: 'subrace', slug: 'high-elf' });
  const brightStar = under('bright-star', { type: 'subrace', slug: 'starlit-elf' });
  const entries = [...core, starlitElf, brightStar];
  const library = libraryOf(entries, []);
  const chainOf = (subrace: LibraryEntryOf<'subrace'>, from = library) => subraceChain(subrace, (slug) => from.bySlug('subrace', slug)).map((entry) => slugOf(entry));

  it('walks the parents from the subrace up to the one under the race', () => {
    expect(chainOf(brightStar)).toEqual(['high-elf', 'starlit-elf', 'bright-star']);
    expect(chainOf(highElf)).toEqual(['high-elf']);
  });

  it('stops at a parent the library lacks and at a loop', () => {
    expect(chainOf(brightStar, libraryOf([...core.filter((entry) => entry !== highElf), starlitElf, brightStar], []))).toEqual(['starlit-elf', 'bright-star']);
    const looped = libraryOf([under('a', { type: 'subrace', slug: 'b' }), under('b', { type: 'subrace', slug: 'a' })], []);
    const a = looped.bySlug('subrace', 'a');
    expect(a === undefined ? [] : chainOf(a, looped)).toEqual(['b', 'a']);
  });

  it('lists the subraces under a race or a subrace', () => {
    const race = library.bySlug('race', 'elf');
    expect(race === undefined ? [] : subracesUnder(entries, race)).toEqual([highElf]);
    expect(subracesUnder(entries, highElf)).toEqual([starlitElf]);
    expect(subracesUnder(entries, brightStar)).toEqual([]);
  });

  describe('subraceLevels', () => {
    const race = library.bySlug('race', 'elf');
    if (race === undefined) {
      throw new Error('The test pack has the Elf.');
    }
    const levelsOf = (chain: LibraryEntryOf<'subrace'>[] | null, from = entries) =>
      subraceLevels(race, chain, (parent) => subracesUnder(from, parent)).map(({ parent, picked, none }) => ({
        parent: slugOf(parent),
        picked: picked === null || picked === 'notFound' ? picked : slugOf(picked),
        none: none === null ? null : slugOf(none),
      }));

    it('picks each level by its parent, None storing nothing under the race and the parent under a subrace', () => {
      expect(levelsOf(null)).toEqual([{ parent: 'elf', picked: null, none: null }]);
      expect(levelsOf([highElf])).toEqual([
        { parent: 'elf', picked: 'high-elf', none: null },
        { parent: 'high-elf', picked: null, none: 'high-elf' },
      ]);
      expect(levelsOf([highElf, starlitElf, brightStar])).toEqual([
        { parent: 'elf', picked: 'high-elf', none: null },
        { parent: 'high-elf', picked: 'starlit-elf', none: 'high-elf' },
        { parent: 'starlit-elf', picked: 'bright-star', none: 'starlit-elf' },
      ]);
    });

    it('ends on neither None nor an option for a stored subrace that is missing or does not reach the race', () => {
      expect(levelsOf([])).toEqual([{ parent: 'elf', picked: 'notFound', none: null }]);
      expect(levelsOf([starlitElf, brightStar])).toEqual([{ parent: 'elf', picked: 'notFound', none: null }]);
    });

    it('picks a subrace once when one below shares its slug', () => {
      const id = 'homebrew-test:subrace:high-elf';
      const twin: LibraryEntryOf<'subrace'> = { ...highElf, id, packId: 'homebrew-test', entry: { ...highElf.entry, id, parent: { type: 'subrace', slug: 'high-elf' } } };
      expect(levelsOf([highElf, twin], [...entries, twin]).map(({ picked }) => picked)).toEqual(['high-elf', 'high-elf', null]);
    });
  });
});

describe('slugOf', () => {
  it('takes the slug from an entry id and from a bare id', () => {
    expect(slugOf({ id: 'srd-5.1:magic-item:ring-of-protection', packId: 'srd-5.1', type: 'magic-item' })).toBe('ring-of-protection');
    expect(slugOfId('phb-2014:subclass:tide')).toBe('tide');
  });
});
