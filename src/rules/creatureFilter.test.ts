import { describe, expect, it } from 'vitest';
import type { CreatureFilter } from '@/domain/creature';
import { libraryEntriesOf, type CreatureEntry, type LibraryEntryOf } from '@/domain/pack';
import { testCreature, testPack } from '@/domain/testPacks';
import { challengeAtMost, creatureFits, fittingCreatures, widenedFilter } from './creatureFilter';

function creature(slug: string, patch: Partial<CreatureEntry>): LibraryEntryOf<'creature'> {
  const entry = testCreature('test-pack', slug, patch);
  return { id: entry.id, packId: 'test-pack', type: 'creature', entry };
}

const wolf = creature('wolf', {});
const panther = creature('panther', { name: 'Panther', challenge: '1/4', speed: { walk: 50, climb: 40 } });
const brownBear = creature('brown-bear', { name: 'Brown Bear', size: 'large', challenge: '1' });
const giantEagle = creature('giant-eagle', { name: 'Giant Eagle', size: 'large', challenge: '1', speed: { walk: 10, fly: 80 } });
const owl = creature('owl', { name: 'Owl', size: 'tiny', challenge: '0', speed: { walk: 5, fly: 60 } });
const crab = creature('crab', { name: 'Crab', size: 'tiny', challenge: '0', speed: { walk: 20, swim: 20 } });
const imp = creature('imp', { name: 'Imp', creatureType: 'fiend', size: 'tiny', challenge: '1', speed: { walk: 20, fly: 40 } });
const unrated = creature('unrated', { name: 'Unrated', challenge: null });
const bats = creature('swarm-of-bats', { name: 'Swarm of Bats', swarm: 'tiny', challenge: '1/4', speed: { walk: 0, fly: 30 } });
const rats = creature('swarm-of-rats', { name: 'Swarm of Rats', swarm: 'tiny', challenge: '1/4' });

describe('challengeAtMost', () => {
  it('compares by the order of the ratings and fails a creature without one', () => {
    expect(challengeAtMost('1/4', '1/4')).toBe(true);
    expect(challengeAtMost('1/8', '1/4')).toBe(true);
    expect(challengeAtMost('1/2', '1/4')).toBe(false);
    expect(challengeAtMost('0', '1/8')).toBe(true);
    expect(challengeAtMost('10', '2')).toBe(false);
    expect(challengeAtMost(null, '30')).toBe(false);
  });
});

describe('creatureFits', () => {
  const companion: CreatureFilter = { types: ['beast'], maxChallenge: ['1/4'], maxSize: 'medium' };

  it('takes a slug without any limit, and a type only within the limits', () => {
    expect(creatureFits(imp, { slugs: ['imp'] }, 1)).toBe(true);
    expect(creatureFits(brownBear, { slugs: ['brown-bear'], maxSize: 'tiny' }, 1)).toBe(true);
    expect(creatureFits(imp, companion, 20)).toBe(false);
    expect(creatureFits(wolf, { slugs: ['imp'] }, 20)).toBe(false);
  });

  it('fits a level 3 companion filter: the wolf and panther, not the brown bear or the giant eagle', () => {
    expect([wolf, panther, brownBear, giantEagle].map((entry) => creatureFits(entry, companion, 3))).toEqual([true, true, false, false]);
  });

  it('reads the challenge table by level, the last value holding above it', () => {
    const forms: CreatureFilter = { types: ['beast'], maxChallenge: ['1/4', '1/4', '1/4', '1/2', '1/2', '1/2', '1/2', '1'] };
    expect(creatureFits(brownBear, forms, 2)).toBe(false);
    expect(creatureFits(brownBear, forms, 8)).toBe(true);
    expect(creatureFits(brownBear, forms, 20)).toBe(true);
    expect(creatureFits(brownBear, forms, 0)).toBe(false);
  });

  it('fails a creature without a challenge when a limit is set, and takes it without one', () => {
    expect(creatureFits(unrated, { types: ['beast'], maxChallenge: ['30'] }, 1)).toBe(false);
    expect(creatureFits(unrated, { types: ['beast'] }, 1)).toBe(true);
  });

  it('holds the size, and the flying and swimming speeds to their levels', () => {
    expect(creatureFits(brownBear, { types: ['beast'], maxSize: 'large' }, 1)).toBe(true);
    expect(creatureFits(brownBear, { types: ['beast'], maxSize: 'medium' }, 1)).toBe(false);
    expect(creatureFits(owl, { types: ['beast'], flyFrom: 8 }, 7)).toBe(false);
    expect(creatureFits(owl, { types: ['beast'], flyFrom: 8 }, 8)).toBe(true);
    expect(creatureFits(crab, { types: ['beast'], swimFrom: 4 }, 3)).toBe(false);
    expect(creatureFits(crab, { types: ['beast'], swimFrom: 4 }, 4)).toBe(true);
    expect(creatureFits(wolf, { types: ['beast'], flyFrom: 8, swimFrom: 4 }, 1)).toBe(true);
  });

  it('refuses a swarm only when the filter leaves swarms out', () => {
    expect(creatureFits(rats, { types: ['beast'] }, 1)).toBe(true);
    expect(creatureFits(rats, { types: ['beast'], swarms: false }, 1)).toBe(false);
    expect(creatureFits(bats, { types: ['beast'], swarms: false }, 20)).toBe(false);
    expect(creatureFits(wolf, { types: ['beast'], swarms: false }, 1)).toBe(true);
  });
});

describe('fittingCreatures', () => {
  it('keeps the creature entries the filter takes, in library order', () => {
    const others = libraryEntriesOf(testPack()).filter((entry) => entry.type !== 'creature');
    expect(fittingCreatures([...others, giantEagle, wolf, imp, panther], { types: ['beast'], maxChallenge: ['1/4'], maxSize: 'medium' }, 3)).toEqual([wolf, panther]);
    expect(fittingCreatures([...others, wolf], { slugs: ['owl'] }, 1)).toEqual([]);
  });
});

describe('widenedFilter', () => {
  it('joins the types and slugs without repeats', () => {
    expect(widenedFilter({ slugs: ['bat', 'cat'] }, [{ slugs: ['imp', 'cat'] }, { types: ['fey'] }])).toEqual({ slugs: ['bat', 'cat', 'imp'], types: ['fey'] });
    expect(widenedFilter({ types: ['beast'] }, [{ types: ['beast', 'elemental'] }])).toEqual({ types: ['beast', 'elemental'] });
  });

  it('takes the larger challenge at each level, the shorter table repeating its last value', () => {
    expect(widenedFilter({ types: ['beast'], maxChallenge: ['1/4', '1/4', '1/2'] }, [{ maxChallenge: ['1', '1/8'] }])).toEqual({
      types: ['beast'],
      maxChallenge: ['1', '1/4', '1/2'],
    });
    expect(widenedFilter({ types: ['beast'], maxChallenge: ['1/4'] }, [{ maxChallenge: ['1/8', '1/8', '1', '2'] }])).toEqual({
      types: ['beast'],
      maxChallenge: ['1/4', '1/4', '1', '2'],
    });
  });

  it('takes the larger size and the earlier fly and swim levels', () => {
    const base: CreatureFilter = { types: ['beast'], maxSize: 'medium', flyFrom: 8, swimFrom: 4 };
    expect(widenedFilter(base, [{ maxSize: 'large', flyFrom: 2 }, { maxSize: 'small', swimFrom: 6, flyFrom: 9 }])).toEqual({
      types: ['beast'],
      maxSize: 'large',
      flyFrom: 2,
      swimFrom: 4,
    });
  });

  it('never narrows: a limit the base lacks stays absent, and a base without widens stays as it is', () => {
    const base: CreatureFilter = { types: ['beast'], slugs: ['bat'] };
    expect(widenedFilter(base, [{ maxChallenge: ['1'], maxSize: 'tiny', flyFrom: 1, swimFrom: 1 }])).toEqual(base);
    expect(widenedFilter(base, [])).toEqual(base);
    expect(widenedFilter({ types: ['beast'], maxChallenge: ['1/4'] }, [{ slugs: ['imp'] }])).toEqual({ types: ['beast'], slugs: ['imp'], maxChallenge: ['1/4'] });
  });

  it("keeps the base's swarm limit whatever the widens say", () => {
    expect(widenedFilter({ types: ['beast'], swarms: false }, [{ types: ['elemental'] }])).toEqual({ types: ['beast', 'elemental'], swarms: false });
    expect(widenedFilter({ types: ['beast'] }, [{ swarms: false }])).toEqual({ types: ['beast'] });
  });
});
