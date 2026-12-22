import { describe, expect, it } from 'vitest';
import { newCharacter, type Character } from '@/domain/character';
import { libraryOf } from '@/domain/library';
import type { Resource } from '@/domain/play';
import { testCreature } from '@/domain/testPacks';
import type { DerivedCreatureRule, DerivedState } from './derive';
import { activeForm, damageInForm, endForm, formFilter, formRules, healHolder, healInForm, startForm, withRecentForm } from './form';
import { testName } from './testLibrary';

const SHAPE = 'x:feature:wild-shape#beast-shape';
const OTHER = 'x:feature:elements#elemental';
const RAGING = 'x:feature:rage#raging';
const source = { id: 'x:feature:grove', name: 'Grove', level: null };

const wildShape: Resource = {
  id: 'x:feature:wild-shape#wild-shape',
  name: 'Wild Shape',
  max: 2,
  used: 0,
  pool: false,
  recovery: { on: 'shortRest', amount: { kind: 'all' } },
  source: 'x:feature:wild-shape#wild-shape',
};

const druid: Character = {
  ...newCharacter({ id: 'druid', campaignId: 'k1', name: testName('Druid'), now: 1 }),
  hitPoints: { current: 20, max: 20, temporary: 0 },
  resources: [wildShape],
};

function state(id: string, form: DerivedState['form'], patch: Partial<DerivedState> = {}): DerivedState {
  return {
    id,
    name: 'Wild Shape',
    source,
    active: false,
    lasts: null,
    stop: null,
    unlessMadeFor: false,
    within: null,
    gives: [],
    pick: null,
    form,
    ...patch,
  };
}

const beasts = { types: ['beast' as const], maxChallenge: ['1/4' as const], swarms: false as const };
const declared = [state(SHAPE, { creatures: beasts, level: 2, picked: null }), state(OTHER, { creatures: { slugs: ['air-elemental'] }, level: 10, picked: null }), state(RAGING, null)];

const inBear = (patch: Partial<Character> = {}): Character => ({
  ...druid,
  states: [SHAPE],
  statePicks: { [SHAPE]: 'brown-bear' },
  formHitPoints: { current: 10 },
  ...patch,
});

describe('formFilter', () => {
  const rules: DerivedCreatureRule[] = [
    { on: SHAPE, rule: { rule: 'widen', creatures: { maxChallenge: ['1'] } }, source },
    { on: SHAPE, rule: { rule: 'magicalAttacks' }, source },
    { on: OTHER, rule: { rule: 'widen', creatures: { types: ['elemental'] } }, source },
  ];

  it("folds the widens on the state into the pick's filter, keeping the swarm limit", () => {
    expect(formFilter({ id: SHAPE, form: { creatures: beasts } }, { creatures: null }, rules)).toEqual({ types: ['beast'], maxChallenge: ['1'], swarms: false });
  });

  it("takes a line's own creatures whole, without the widens", () => {
    const elementals = { slugs: ['air-elemental', 'earth-elemental'] };
    expect(formFilter({ id: SHAPE, form: { creatures: beasts } }, { creatures: elementals }, rules)).toEqual(elementals);
  });
});

describe('formRules', () => {
  it('keeps the rules on the form, widens apart', () => {
    const rules: DerivedCreatureRule[] = [
      { on: SHAPE, rule: { rule: 'widen', creatures: { maxChallenge: ['1'] } }, source },
      { on: SHAPE, rule: { rule: 'magicalAttacks' }, source },
      { on: OTHER, rule: { rule: 'canCast' }, source },
    ];
    expect(formRules(SHAPE, rules)).toEqual([{ rule: { rule: 'magicalAttacks' }, source }]);
  });
});

describe('activeForm', () => {
  const bear = testCreature('x', 'brown-bear', { name: 'Brown Bear', challenge: '1', size: 'large' });
  const library = libraryOf([{ id: bear.id, packId: 'x', type: 'creature', entry: bear }], []);

  it('finds the active form with its creature, or none', () => {
    const held = state(SHAPE, { creatures: beasts, level: 2, picked: 'brown-bear' }, { active: true });
    const found = activeForm({ states: [state(RAGING, null, { active: true }), held] }, library);
    expect(found).toMatchObject({ state: held, slug: 'brown-bear' });
    expect(found?.entry?.entry.name).toBe('Brown Bear');
    expect(activeForm({ states: [state(SHAPE, { creatures: beasts, level: 2, picked: null }, { active: true })] }, library)).toBeNull();
    expect(activeForm({ states: [state(SHAPE, { creatures: beasts, level: 2, picked: 'brown-bear' })] }, library)).toBeNull();
  });

  it('keeps a form whose creature the library lacks, without the creature', () => {
    const held = state(SHAPE, { creatures: beasts, level: 2, picked: 'giant-elk' }, { active: true });
    expect(activeForm({ states: [held] }, library)).toEqual({ state: held, slug: 'giant-elk', entry: null });
  });
});

describe('startForm', () => {
  const cost = [{ id: wildShape.id, amount: 1 }];

  it('spends the cost and begins the form at its maximum with the creature picked', () => {
    expect(startForm(druid, SHAPE, cost, 'wolf', 11, declared)).toEqual({
      ok: true,
      character: {
        ...druid,
        resources: [{ ...wildShape, used: 1 }],
        states: [SHAPE],
        statePicks: { [SHAPE]: 'wolf' },
        formHitPoints: { current: 11 },
        recentForms: ['wolf'],
      },
    });
  });

  it('ends a form already held first, and leaves other states alone', () => {
    const held = inBear({ states: [RAGING, SHAPE] });
    expect(startForm(held, OTHER, [], 'air-elemental', 90, declared)).toEqual({
      ok: true,
      character: { ...held, states: [RAGING, OTHER], statePicks: { [OTHER]: 'air-elemental' }, formHitPoints: { current: 90 }, recentForms: ['air-elemental'] },
    });
  });

  it('moves a creature used before to the front of the recent forms', () => {
    const started = startForm({ ...druid, recentForms: ['brown-bear', 'wolf', 'cat'] }, SHAPE, cost, 'wolf', 11, declared);
    expect(started.ok && started.character.recentForms).toEqual(['wolf', 'brown-bear', 'cat']);
  });

  it('changes nothing when the cost is short', () => {
    const spent = { ...druid, resources: [{ ...wildShape, used: 2 }] };
    expect(startForm(spent, SHAPE, cost, 'wolf', 11, declared)).toEqual({ ok: false, reason: 'notEnough' });
  });
});

describe('withRecentForm', () => {
  it('puts the creature first, once', () => {
    expect(withRecentForm([], 'wolf')).toEqual(['wolf']);
    expect(withRecentForm(['cat', 'wolf'], 'wolf')).toEqual(['wolf', 'cat']);
    expect(withRecentForm(['wolf', 'cat'], 'wolf')).toEqual(['wolf', 'cat']);
  });

  it('keeps at most 10, the oldest dropped', () => {
    const ten = Array.from({ length: 10 }, (_, index) => `beast-${String(index)}`);
    expect(withRecentForm(ten, 'wolf')).toEqual(['wolf', ...ten.slice(0, 9)]);
    expect(withRecentForm(ten, 'beast-9')).toEqual(['beast-9', ...ten.slice(0, 9)]);
  });
});

describe('endForm', () => {
  it('ends the form and drops its hit points', () => {
    expect(endForm(inBear({ states: [RAGING, SHAPE] }), SHAPE, declared)).toEqual({ ...druid, states: [RAGING], formHitPoints: null });
  });

  it('leaves the recent forms alone', () => {
    expect(endForm(inBear({ recentForms: ['brown-bear', 'wolf'] }), SHAPE, declared).recentForms).toEqual(['brown-bear', 'wolf']);
  });

  it('keeps the hit points of a form that still holds', () => {
    const raging = inBear({ states: [RAGING, SHAPE] });
    expect(endForm(raging, RAGING, declared)).toEqual(inBear());
  });

  it('drops the hit points of a form ended with the state it was within', () => {
    const within = [state(RAGING, null), state(SHAPE, { creatures: beasts, level: 2, picked: null }, { within: RAGING })];
    expect(endForm(inBear({ states: [RAGING, SHAPE] }), RAGING, within)).toEqual({ ...druid, formHitPoints: null });
  });
});

describe('damageInForm', () => {
  it('takes the hit from the form while it lasts, with the DC from the whole hit', () => {
    const concentrating = inBear({ concentration: 'Entangle' });
    expect(damageInForm(concentrating, 4, SHAPE, declared)).toEqual({
      character: { ...concentrating, formHitPoints: { current: 6 } },
      concentrationDc: 10,
      ended: false,
      carried: 0,
    });
  });

  it("takes the character's temporary hit points first", () => {
    const shielded = inBear({ hitPoints: { current: 20, max: 20, temporary: 5 } });
    expect(damageInForm(shielded, 3, SHAPE, declared).character).toMatchObject({ hitPoints: { current: 20, temporary: 2 }, formHitPoints: { current: 10 } });
    expect(damageInForm(shielded, 8, SHAPE, declared).character).toMatchObject({ hitPoints: { current: 20, temporary: 0 }, formHitPoints: { current: 7 } });
  });

  it('ends the form at 0 and carries the rest over to the character (SRD 5.1 page 20: 10 damage at 1 HP is 9)', () => {
    const result = damageInForm(inBear({ formHitPoints: { current: 1 } }), 10, SHAPE, declared);
    expect(result).toEqual({
      character: { ...druid, hitPoints: { current: 11, max: 20, temporary: 0 }, formHitPoints: null },
      concentrationDc: null,
      ended: true,
      carried: 9,
    });
  });

  it('ends the form at exactly 0 with nothing carried', () => {
    const result = damageInForm(inBear({ hitPoints: { current: 20, max: 20, temporary: 2 } }), 12, SHAPE, declared);
    expect(result).toMatchObject({ ended: true, carried: 0, character: { hitPoints: { current: 20, temporary: 0 }, formHitPoints: null, states: [] } });
  });

  it('counts the whole hit for concentration, and ends it when the carry-over drops the character', () => {
    expect(damageInForm(inBear({ concentration: 'Entangle' }), 30, SHAPE, declared)).toMatchObject({
      character: { hitPoints: { current: 0 }, concentration: null },
      concentrationDc: null,
      carried: 20,
    });
    expect(damageInForm(inBear({ concentration: 'Entangle' }), 26, SHAPE, declared)).toMatchObject({
      character: { hitPoints: { current: 4 }, concentration: 'Entangle' },
      concentrationDc: 13,
      carried: 16,
    });
  });

  it('is plain damage without a form pool', () => {
    expect(damageInForm(druid, 5, SHAPE, declared)).toEqual({ character: { ...druid, hitPoints: { current: 15, max: 20, temporary: 0 } }, concentrationDc: null, ended: false, carried: 0 });
  });
});

describe('healInForm', () => {
  it('heals the form up to its maximum and leaves the character alone', () => {
    expect(healInForm(inBear(), 5, 34)).toEqual(inBear({ formHitPoints: { current: 15 } }));
    expect(healInForm(inBear(), 50, 34)).toEqual(inBear({ formHitPoints: { current: 34 } }));
    expect(healInForm(druid, 5, 34)).toEqual(druid);
  });
});

describe('healHolder', () => {
  it('heals the form pool up to its maximum while in a form', () => {
    expect(healHolder(inBear(), 30, 34)).toEqual(inBear({ formHitPoints: { current: 34 } }));
  });

  it('heals nothing in a form whose maximum is unknown', () => {
    expect(healHolder(inBear(), 5, null)).toEqual(inBear());
  });

  it('heals the character outside a form and settles the death saves', () => {
    const down = { ...druid, hitPoints: { current: 0, max: 20, temporary: 0 }, deathSaves: { successes: 1, failures: 2 } };
    expect(healHolder(down, 7, null)).toEqual({ ...down, hitPoints: { current: 7, max: 20, temporary: 0 }, deathSaves: { successes: 0, failures: 0 } });
    expect(healHolder(druid, 5, 34)).toEqual(druid);
  });
});
