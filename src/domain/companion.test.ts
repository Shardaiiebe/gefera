import { describe, expect, it } from 'vitest';
import {
  COMPANION_LIMITS,
  isStorableCompanion,
  namesAfterFormChange,
  newCompanion,
  withCompanionPatch,
  type Companion,
  type CompanionFields,
} from './companion';
import { testCreature } from './testPacks';

const plain = testCreature('srd-5.1', 'wolf');
const wolf = testCreature('srd-5.1', 'wolf', {
  attacks: [
    ...plain.attacks,
    { name: 'Web', type: 'ranged', toHit: 5, ability: 'dex', reach: null, range: { normal: 30, long: 60 }, damage: [], text: null, uses: { kind: 'recharge', min: 5 } },
  ],
  actions: [{ name: 'Howl', text: 'The wolf howls.', uses: { kind: 'rest', count: 3, rest: 'short' }, timing: 'bonusAction' }],
});

const fields: CompanionFields = {
  grant: 'srd-5.1:spell:find-familiar#familiar',
  role: 'familiar',
  state: null,
  nickname: null,
  creature: wolf,
  libraryRef: { packId: 'srd-5.1', entryId: wolf.id },
  castLevel: 1,
  creatureType: null,
  maxHitPoints: 11,
};

const { maxHitPoints, ...stored } = fields;
const companion = newCompanion({ id: 'co1', owner: { id: 'h1', campaignId: 'c1' }, fields, now: 5 });

describe('newCompanion', () => {
  it('starts at full HP in no condition, with no uses spent, not set aside', () => {
    expect(companion).toEqual({
      id: 'co1',
      characterId: 'h1',
      campaignId: 'c1',
      ...stored,
      formNames: [],
      hitPoints: { current: maxHitPoints, max: maxHitPoints, temporary: 0 },
      conditions: [],
      exhaustion: 0,
      actionUses: {},
      setAside: false,
      createdAt: 5,
      updatedAt: 5,
    });
    expect(isStorableCompanion(companion)).toBe(true);
  });
});

describe('isStorableCompanion', () => {
  it('takes a summons key, no grant, a nickname and uses within their counts', () => {
    expect(isStorableCompanion({ ...companion, grant: 'find-familiar#familiar' })).toBe(true);
    expect(isStorableCompanion({ ...companion, grant: null, castLevel: null, nickname: 'Grey' })).toBe(true);
    expect(isStorableCompanion({ ...companion, actionUses: { Web: 1, Howl: 3 } })).toBe(true);
    expect(isStorableCompanion({ ...companion, actionUses: { Howl: 0 } })).toBe(true);
  });

  it('takes up to 50 names of other forms, a cleared one too', () => {
    const formNames = Array.from({ length: 50 }, (_, index) => ({ form: `srd-5.1:creature:c${String(index)}`, name: index === 0 ? null : 'Grey' }));
    expect(isStorableCompanion({ ...companion, formNames })).toBe(true);
  });

  it('takes a state key and a picked type', () => {
    expect(isStorableCompanion({ ...companion, state: 'test-extras:feature:tide-channel-divinity-riptide#riptide' })).toBe(true);
    expect(isStorableCompanion({ ...companion, creatureType: 'fey' })).toBe(true);
  });

  it("takes a maximum of 0, which a creature's numbers can add up to", () => {
    expect(isStorableCompanion({ ...companion, hitPoints: { current: 0, max: 0, temporary: 0 } })).toBe(true);
  });

  it.each<[string, Partial<Companion>]>([
    ['an empty id', { id: '' }],
    ['no owner', { characterId: '' }],
    ['a grant without a companion id', { grant: 'srd-5.1:spell:find-familiar' }],
    ['a grant with an empty key', { grant: '#familiar' }],
    ['a grant with a space', { grant: 'find familiar#familiar' }],
    ['a role no grant has', { role: 'pet' as Companion['role'] }],
    ['a state without its entry', { state: '#riptide' }],
    ['a state without a state id', { state: 'test-extras:feature:tide-channel-divinity-riptide' }],
    ['a type no creature has', { creatureType: 'pet' as Companion['creatureType'] }],
    ['a nickname over 100 characters', { nickname: 'a'.repeat(101) }],
    ['an untrimmed nickname', { nickname: 'Grey ' }],
    ['a form name for its current form', { formNames: [{ form: wolf.id, name: 'Grey' }] }],
    ['a form named twice', { formNames: [{ form: 'srd-5.1:creature:owl', name: 'Grey' }, { form: 'srd-5.1:creature:owl', name: null }] }],
    ['an empty form', { formNames: [{ form: '', name: 'Grey' }] }],
    ['a blank form name', { formNames: [{ form: 'srd-5.1:creature:owl', name: '' }] }],
    ['an untrimmed form name', { formNames: [{ form: 'srd-5.1:creature:owl', name: ' Grey' }] }],
    ['a form name over 100 characters', { formNames: [{ form: 'srd-5.1:creature:owl', name: 'a'.repeat(101) }] }],
    ['a form name entry with an unknown key', { formNames: [{ form: 'srd-5.1:creature:owl', name: 'Grey', extra: 1 } as Companion['formNames'][number]] }],
    ['more than 50 form names', { formNames: Array.from({ length: 51 }, (_, index) => ({ form: `srd-5.1:creature:c${String(index)}`, name: null })) }],
    ['a cast level of 0', { castLevel: 0 }],
    ['negative hit points', { hitPoints: { current: -1, max: 11, temporary: 0 } }],
    ['a negative maximum', { hitPoints: { current: 0, max: -1, temporary: 0 } }],
    ['no maximum', { hitPoints: { current: 1, temporary: 0 } as Companion['hitPoints'] }],
    ['temporary hit points of 1,000', { hitPoints: { current: 1, max: 11, temporary: 1_000 } }],
    ['a recharge used twice', { actionUses: { Web: 2 } }],
    ['rest uses over their count', { actionUses: { Howl: 4 } }],
    ['uses of an attack without uses', { actionUses: { Bite: 1 } }],
    ['negative uses', { actionUses: { Howl: -1 } }],
    ['a library link to another pack', { libraryRef: { packId: 'test-book', entryId: 'test-book:creature:wolf' } }],
    ['a creature that is not valid', { creature: { ...wolf, alignment: '' } }],
  ])('refuses %s', (_label, patch) => {
    expect(isStorableCompanion({ ...companion, ...patch })).toBe(false);
  });
});

describe('withCompanionPatch', () => {
  it('applies the patch with the time, conditions in list order', () => {
    expect(withCompanionPatch(companion, { conditions: ['prone', 'blinded'], exhaustion: 1 }, 9)).toEqual({
      ...companion,
      conditions: ['blinded', 'prone'],
      exhaustion: 1,
      updatedAt: 9,
    });
  });

  it('spends no uses of a new creature unless the patch sets them, and keeps them for the same creature', () => {
    const used = { ...companion, actionUses: { Howl: 2 } };
    const imp = { ...wolf, id: 'srd-5.1:creature:imp', name: 'Imp' };
    const libraryRef = { packId: 'srd-5.1', entryId: imp.id };
    expect(withCompanionPatch(used, { creature: imp, libraryRef }, 9)).toEqual({ ...used, creature: imp, libraryRef, actionUses: {}, updatedAt: 9 });
    expect(withCompanionPatch(used, { creature: imp, libraryRef, actionUses: { Web: 1 } }, 9)?.actionUses).toEqual({ Web: 1 });
    expect(withCompanionPatch(used, { creature: wolf, castLevel: 2 }, 9)?.actionUses).toEqual({ Howl: 2 });
  });

  it('gives null when nothing changes', () => {
    expect(withCompanionPatch(companion, {}, 9)).toBeNull();
    expect(withCompanionPatch(companion, { hitPoints: { current: 11, max: 11, temporary: 0 }, setAside: false, conditions: [] }, 9)).toBeNull();
    const prone = { ...companion, conditions: ['blinded' as const, 'prone' as const] };
    expect(withCompanionPatch(prone, { conditions: ['prone', 'blinded'] }, 9)).toBeNull();
  });
});

describe('namesAfterFormChange', () => {
  const owl = testCreature('srd-5.1', 'owl', { name: 'Owl' });
  const crab = testCreature('srd-5.1', 'crab', { name: 'Crab' });
  const hoothoot = { ...companion, nickname: 'Hoothoot', creature: owl, libraryRef: { packId: 'srd-5.1', entryId: owl.id }, actionUses: {} };

  function changedTo(current: Companion, creature: Companion['creature']): Companion {
    return { ...current, ...namesAfterFormChange(current, creature.id), creature, libraryRef: { packId: 'srd-5.1', entryId: creature.id } };
  }

  it('keeps the current name for a form it has never been, and remembers the one it left', () => {
    const asCrab = changedTo(hoothoot, crab);
    expect(asCrab).toMatchObject({ nickname: 'Hoothoot', formNames: [{ form: owl.id, name: 'Hoothoot' }] });
    expect(isStorableCompanion(asCrab)).toBe(true);
  });

  it('brings back the name of a form it has been, renamed or not', () => {
    const asCrab = { ...changedTo(hoothoot, crab), nickname: 'Mr.Crabs' };
    const backAsOwl = changedTo(asCrab, owl);
    expect(backAsOwl).toMatchObject({ nickname: 'Hoothoot', formNames: [{ form: crab.id, name: 'Mr.Crabs' }] });
    const crabAgain = changedTo(backAsOwl, crab);
    expect(crabAgain).toMatchObject({ nickname: 'Mr.Crabs', formNames: [{ form: owl.id, name: 'Hoothoot' }] });
    expect(isStorableCompanion(backAsOwl)).toBe(true);
    expect(isStorableCompanion(crabAgain)).toBe(true);
  });

  it('remembers a cleared name, so the form comes back with its own name', () => {
    const cleared = { ...changedTo(hoothoot, crab), nickname: null };
    const backAsOwl = changedTo(cleared, owl);
    expect(backAsOwl.formNames).toEqual([{ form: crab.id, name: null }]);
    expect(changedTo(backAsOwl, crab).nickname).toBeNull();
  });

  it('changes nothing for the same form', () => {
    const remembered = { ...hoothoot, formNames: [{ form: crab.id, name: 'Mr.Crabs' }] };
    expect(namesAfterFormChange(remembered, owl.id)).toEqual({ nickname: 'Hoothoot', formNames: remembered.formNames });
  });

  it('drops the oldest name past the limit', () => {
    const formNames = Array.from({ length: COMPANION_LIMITS.formNames }, (_, index) => ({ form: `srd-5.1:creature:c${String(index)}`, name: null }));
    const asCrab = changedTo({ ...hoothoot, formNames }, crab);
    expect(asCrab.formNames).toHaveLength(COMPANION_LIMITS.formNames);
    expect(asCrab.formNames[0]?.form).toBe('srd-5.1:creature:c1');
    expect(asCrab.formNames.at(-1)).toEqual({ form: owl.id, name: 'Hoothoot' });
    expect(isStorableCompanion(asCrab)).toBe(true);
  });
});
