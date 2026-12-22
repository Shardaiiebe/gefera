import { describe, expect, it } from 'vitest';
import { newCompanion, type Companion } from '@/domain/companion';
import type { CreatureEntry, LibraryEntryOf } from '@/domain/pack';
import { testCreature } from '@/domain/testPacks';
import {
  asksCastLevel,
  bringUpPlan,
  companionUndoApplies,
  deletedCompanions,
  followedCastLevel,
  lineCastLevel,
  lineGrantOf,
  restoredPatch,
  stateCompanionsOf,
  summonsGrantOf,
  type CompanionUndoPart,
} from './bringUp';
import type { CompanionGrant } from './companionGrants';

const FAMILIAR = 'srd-5.1:spell:find-familiar';

function grant(key: string, patch: Partial<CompanionGrant> = {}): CompanionGrant {
  return {
    key,
    name: 'Find Familiar',
    role: 'familiar',
    source: { id: FAMILIAR, name: 'Find Familiar', level: null },
    level: 3,
    classId: null,
    state: null,
    filter: { slugs: ['owl', 'cat'] },
    rules: [],
    spellcasting: null,
    spellLevel: 1,
    ...patch,
  };
}

const familiar = grant(`${FAMILIAR}#familiar`);
const owl = testCreature('srd-5.1', 'owl', { name: 'Owl' });
const cat = testCreature('srd-5.1', 'cat', { name: 'Cat' });
const entry = (creature: CreatureEntry): LibraryEntryOf<'creature'> => ({ id: creature.id, packId: 'srd-5.1', type: 'creature', entry: creature });
// A creature whose numbers follow the spell level, as some summoning spells' creatures do.
const spirit = testCreature('srd-5.1', 'spirit', { name: 'Spirit', armorClass: { value: { base: 11, plus: [{ kind: 'spellLevel', above: 0 }] }, note: null } });

function companion(id: string, patch: Partial<Companion> = {}): Companion {
  return {
    ...newCompanion({
      id,
      owner: { id: 'veylan', campaignId: 'k1' },
      fields: {
        grant: familiar.key,
        role: 'familiar',
        state: null,
        nickname: null,
        creature: owl,
        libraryRef: { packId: 'srd-5.1', entryId: owl.id },
        castLevel: null,
        creatureType: null,
        maxHitPoints: 1,
      },
      now: 1,
    }),
    ...patch,
  };
}

describe('summonsGrantOf', () => {
  const chain = grant('srd-5.1:feature:pact-of-the-chain#familiar', { source: { id: FAMILIAR, name: 'Pact of the Chain', level: 3 }, spellLevel: null });

  it("finds the summons of the spell's library entry, not an effect grant from the same entry", () => {
    expect(summonsGrantOf({ libraryRef: { packId: 'srd-5.1', entryId: FAMILIAR } }, [chain, familiar])).toBe(familiar);
    expect(summonsGrantOf({ libraryRef: { packId: 'srd-5.1', entryId: FAMILIAR } }, [chain])).toBeNull();
  });

  it('finds none for a spell of the player or of another entry', () => {
    expect(summonsGrantOf({ libraryRef: null }, [familiar])).toBeNull();
    expect(summonsGrantOf({ libraryRef: { packId: 'srd-5.1', entryId: 'srd-5.1:spell:find-steed' } }, [familiar])).toBeNull();
  });
});

describe('lineGrantOf', () => {
  const defender = grant('test-options:feature:rigger-iron-hound#hound', { spellLevel: null });

  it('finds the grant by its key, and none for a key the sheet has no grant of or no key', () => {
    expect(lineGrantOf(defender.key, [familiar, defender])).toBe(defender);
    expect(lineGrantOf('test-options:feature:houndwarden-trail-hound#hound', [familiar, defender])).toBeNull();
    expect(lineGrantOf(null, [familiar, defender])).toBeNull();
  });
});

describe('lineCastLevel', () => {
  const summons = grant('homebrew-mine:spell:summon-spirit#summon', { spellLevel: 2 });
  const defender = grant('test-options:feature:rigger-iron-hound#hound', { spellLevel: null });

  it("casts a spell's summons at the spent slot's level, never below the spell's own, so Cast at is never asked", () => {
    expect(lineCastLevel(summons, 4)).toBe(4);
    expect(lineCastLevel(summons, 1)).toBe(2);
    const plan = bringUpPlan(summons, [], [entry(spirit)], (each) => asksCastLevel(summons, lineCastLevel(summons, 3), each.entry));
    expect(plan).toEqual({ kind: 'add', only: entry(spirit) });
    expect(followedCastLevel(spirit, lineCastLevel(summons, 3))).toBe(3);
  });

  it('casts nothing without a slot, for a companion that is no spell summons, or without a grant', () => {
    expect(lineCastLevel(summons, null)).toBeNull();
    expect(lineCastLevel(defender, 3)).toBeNull();
    expect(lineCastLevel(null, 3)).toBeNull();
  });
});

describe('bringUpPlan', () => {
  const asksNothing = () => false;

  it('adds nothing when no creature fits and none of the grant is held', () => {
    expect(bringUpPlan(familiar, [companion('other', { grant: 'srd-5.1:spell:find-steed#steed' })], [], asksNothing)).toEqual({ kind: 'none' });
  });

  it('brings back the one out, before any dismissed one', () => {
    const out = companion('out', { updatedAt: 2 });
    const dismissed = companion('dismissed', { setAside: true, updatedAt: 9 });
    expect(bringUpPlan(familiar, [dismissed, out], [], asksNothing)).toEqual({ kind: 'restore', companion: out });
  });

  it('brings back the one dismissed last', () => {
    const earlier = companion('earlier', { setAside: true, updatedAt: 3 });
    const last = companion('last', { setAside: true, updatedAt: 7 });
    const other = companion('other', { grant: null, updatedAt: 9 });
    expect(bringUpPlan(familiar, [earlier, last, other, companion('older', { setAside: true, updatedAt: 5 })], [entry(owl)], asksNothing)).toEqual({
      kind: 'restore',
      companion: last,
    });
  });

  it('adds the only creature that fits at once, unless it asks for a type', () => {
    expect(bringUpPlan(familiar, [], [entry(owl)], asksNothing)).toEqual({ kind: 'add', only: entry(owl) });
    expect(bringUpPlan(familiar, [], [entry(owl)], () => true)).toEqual({ kind: 'add', only: null });
  });

  it('lets the owner pick when more creatures fit', () => {
    expect(bringUpPlan(familiar, [], [entry(owl), entry(cat)], asksNothing)).toEqual({ kind: 'add', only: null });
  });

  it("lets the owner pick a summons' only creature that follows the spell level when nothing was cast", () => {
    const summons = grant('test-options:spell:call-of-the-wild#beast', { spellLevel: 2 });
    const plan = (castLevel: number | null) => bringUpPlan(summons, [], [entry(spirit)], (each) => asksCastLevel(summons, castLevel, each.entry));
    expect(plan(null)).toEqual({ kind: 'add', only: null });
    expect(plan(3)).toEqual({ kind: 'add', only: entry(spirit) });
    expect(asksCastLevel(summons, null, owl)).toBe(false);
    expect(asksCastLevel({ spellLevel: null }, null, spirit)).toBe(false);
  });
});

describe('restoredPatch', () => {
  it('brings the companion back at full hit points, temporary ones gone, its conditions kept', () => {
    const hurt = companion('c1', { setAside: true, hitPoints: { current: 3, max: 7, temporary: 4 }, conditions: ['poisoned'], exhaustion: 2 });
    expect(restoredPatch(hurt, 9, 3)).toEqual({ setAside: false, hitPoints: { current: 9, max: 9, temporary: 0 } });
  });

  it('takes the cast level only for a creature that follows it', () => {
    expect(restoredPatch(companion('c1', { creature: spirit, castLevel: 2 }), 30, 4)).toEqual({
      setAside: false,
      hitPoints: { current: 30, max: 30, temporary: 0 },
      castLevel: 4,
    });
    expect(followedCastLevel(spirit, 4)).toBe(4);
    expect(followedCastLevel(owl, 4)).toBeNull();
  });

  it("keeps the companion's cast level for a line, which casts nothing", () => {
    expect(restoredPatch(companion('c1', { creature: spirit, castLevel: 2 }), 30, null)).toEqual({
      setAside: false,
      hitPoints: { current: 30, max: 30, temporary: 0 },
    });
    expect(followedCastLevel(spirit, null)).toBeNull();
  });
});

describe('companionUndoApplies', () => {
  const removed: CompanionUndoPart = { kind: 'remove', id: 'c1', written: 5 };
  const put: CompanionUndoPart = { kind: 'put', before: companion('c1'), written: 5 };

  it('applies while the companion is as the cast wrote it', () => {
    expect(companionUndoApplies({ updatedAt: 5 }, removed)).toBe(true);
    expect(companionUndoApplies({ updatedAt: 5 }, put)).toBe(true);
  });

  it('skips a companion changed or deleted since', () => {
    expect(companionUndoApplies({ updatedAt: 6 }, removed)).toBe(false);
    expect(companionUndoApplies(undefined, put)).toBe(false);
  });
});

describe('stateCompanionsOf and deletedCompanions', () => {
  const shadow = companion('shadow', { state: 'cloak#twin-image', hitPoints: { current: 3, max: 20, temporary: 0 } });
  const owl1 = companion('owl');

  it('keeps only the companions held in a state', () => {
    expect(stateCompanionsOf([owl1, shadow])).toEqual([shadow]);
  });

  it('gives back the kept companions no longer stored, as they were', () => {
    expect(deletedCompanions([shadow], new Set(['owl']))).toEqual([shadow]);
    expect(deletedCompanions([shadow], new Set(['owl', 'shadow']))).toEqual([]);
  });
});
