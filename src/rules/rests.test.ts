import { describe, expect, it } from 'vitest';
import { newCharacter, type Character } from '@/domain/character';
import { parseName } from '@/domain/name';
import { emptyPlayFields, type HitDie, type Recovery, type Resource, type SlotCount } from '@/domain/play';
import { dawn, hitDiceAfterLongRest, longRest, shortRest } from './rests';

const parsed = parseName('Veylan');
if (!parsed.ok) {
  throw new Error('Invalid test name');
}

function resource(id: string, recovery: Recovery, used: number, max = 5): Resource {
  return { id, name: id, max, used, pool: false, recovery, source: null };
}

const all = { kind: 'all' } as const;

const RESOURCES: Resource[] = [
  resource('channel', { on: 'shortRest', amount: all }, 2, 2),
  resource('rage', { on: 'longRest', amount: all, onShortRest: null }, 3),
  resource('points', { on: 'longRest', amount: all, onShortRest: 4 }, 15, 20),
  resource('wand', { on: 'dawn', amount: { kind: 'entered' } }, 5, 7),
  resource('cube', { on: 'dawn', amount: { kind: 'fixed', amount: 2 } }, 3, 36),
  resource('wishes', { on: 'manual' }, 1, 3),
];

function hitDice(entries: Partial<Record<HitDie, SlotCount>>): Record<HitDie, SlotCount> {
  return { ...emptyPlayFields().hitDice, ...entries };
}

const tired: Character = {
  ...newCharacter({ id: 'c1', campaignId: 'k1', name: parsed.name, now: 1 }),
  hitPoints: { current: 5, max: 31, temporary: 4 },
  spellSlots: emptyPlayFields().spellSlots.map((slot, index) => (index < 3 ? { max: 3, used: 2 } : slot)),
  pactSlots: { count: 2, level: 3, used: 2 },
  resources: RESOURCES,
  hitDice: hitDice({ d8: { max: 5, used: 1 } }),
  conditions: ['poisoned'],
  exhaustion: 2,
  concentration: 'Bless',
};

const NO_DICE = { d6: 0, d8: 0, d10: 0, d12: 0 };

describe('shortRest', () => {
  it('spends hit dice, heals by the amount entered and brings back short-rest things', () => {
    const result = shortRest(tired, { hitDiceSpent: { ...NO_DICE, d8: 2 }, hitPointsRegained: 11, entered: {} });

    expect(result).toEqual({
      ok: true,
      character: {
        ...tired,
        hitPoints: { current: 16, max: 31, temporary: 4 },
        hitDice: hitDice({ d8: { max: 5, used: 3 } }),
        pactSlots: { count: 2, level: 3, used: 0 },
        resources: [
          { ...RESOURCES[0], used: 0 },
          RESOURCES[1],
          { ...RESOURCES[2], used: 11 },
          RESOURCES[3],
          RESOURCES[4],
          RESOURCES[5],
        ],
      },
    });
  });

  it('heals no higher than the maximum and keeps HP above a lowered maximum', () => {
    const spend = { hitDiceSpent: NO_DICE, hitPointsRegained: 50, entered: {} };
    const healed = shortRest(tired, spend);
    const over = shortRest({ ...tired, hitPoints: { current: 40, max: 31, temporary: 0 } }, spend);

    expect(healed.ok && healed.character.hitPoints.current).toBe(31);
    expect(over.ok && over.character.hitPoints.current).toBe(40);
  });

  it('leaves spell slots, conditions, exhaustion and concentration alone', () => {
    const result = shortRest(tired, { hitDiceSpent: NO_DICE, hitPointsRegained: 0, entered: {} });

    expect(result.ok && result.character).toMatchObject({
      spellSlots: tired.spellSlots,
      conditions: ['poisoned'],
      exhaustion: 2,
      concentration: 'Bless',
    });
  });

  it('keeps extra slots, which only a long rest takes away', () => {
    const created = { ...tired, extraSlots: [0, 0, 1, 2, 0, 0, 0, 0, 0] };
    const short = shortRest(created, { hitDiceSpent: NO_DICE, hitPointsRegained: 0, entered: {} });
    const long = longRest(created, {});

    expect(short.ok && short.character.extraSlots).toEqual([0, 0, 1, 2, 0, 0, 0, 0, 0]);
    expect(long.ok && long.character.extraSlots).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(dawn(created, {}).extraSlots).toEqual([0, 0, 1, 2, 0, 0, 0, 0, 0]);
  });

  it('ends every state and forgets its pick, as a long rest and Dawn do', () => {
    const raging = {
      ...tired,
      states: ['x:feature:rage#raging', 'x:feature:guise#guise'],
      statePicks: { 'x:feature:guise#guise': 'guise-spring' },
    };
    const short = shortRest(raging, { hitDiceSpent: NO_DICE, hitPointsRegained: 0, entered: {} });
    const long = longRest(raging, {});
    expect(short.ok && [short.character.states, short.character.statePicks]).toEqual([[], {}]);
    expect(long.ok && [long.character.states, long.character.statePicks]).toEqual([[], {}]);
    expect([dawn(raging, {}).states, dawn(raging, {}).statePicks]).toEqual([[], {}]);
  });

  it('refuses to spend more hit dice than are left and changes nothing', () => {
    expect(shortRest(tired, { hitDiceSpent: { ...NO_DICE, d8: 5 }, hitPointsRegained: 20, entered: {} })).toEqual({
      ok: false,
      reason: 'notEnoughHitDice',
    });
    expect(shortRest(tired, { hitDiceSpent: { ...NO_DICE, d12: 1 }, hitPointsRegained: 5, entered: {} })).toEqual({
      ok: false,
      reason: 'notEnoughHitDice',
    });
  });

  it.each([-1, 0.5, Number.NaN])('refuses %s hit dice', (count) => {
    expect(shortRest(tired, { hitDiceSpent: { ...NO_DICE, d8: count }, hitPointsRegained: 5, entered: {} })).toEqual({
      ok: false,
      reason: 'invalidAmount',
    });
  });

  it('clears death saves once healed and keeps them at 0 HP', () => {
    const dying = { ...tired, hitPoints: { current: 0, max: 31, temporary: 0 }, deathSaves: { successes: 3, failures: 1 } };

    const healed = shortRest(dying, { hitDiceSpent: { ...NO_DICE, d8: 1 }, hitPointsRegained: 6, entered: {} });
    const unhealed = shortRest(dying, { hitDiceSpent: NO_DICE, hitPointsRegained: 0, entered: {} });

    expect(healed.ok && healed.character.deathSaves).toEqual({ successes: 0, failures: 0 });
    expect(unhealed.ok && unhealed.character.deathSaves).toEqual({ successes: 3, failures: 1 });
  });

  it('asks for an entered amount for a short-rest resource that needs one', () => {
    const song = resource('song', { on: 'shortRest', amount: { kind: 'entered' } }, 3);
    const input = { hitDiceSpent: NO_DICE, hitPointsRegained: 0, entered: { song: 2 } };
    const result = shortRest({ ...tired, resources: [song] }, input);

    expect(result.ok && result.character.resources[0]?.used).toBe(1);
  });
});

describe('hitDiceAfterLongRest', () => {
  it.each<[string, Partial<Record<HitDie, SlotCount>>, Partial<Record<HitDie, SlotCount>>]>([
    ['8 dice with 6 spent get 4 back', { d8: { max: 8, used: 6 } }, { d8: { max: 8, used: 2 } }],
    ['1 die gets 1 back', { d10: { max: 1, used: 1 } }, { d10: { max: 1, used: 0 } }],
    ['5 dice get 2 back', { d6: { max: 5, used: 5 } }, { d6: { max: 5, used: 3 } }],
    ['fewer spent than the half all come back', { d8: { max: 8, used: 3 } }, { d8: { max: 8, used: 0 } }],
    [
      'mixed dice get the largest back first',
      { d10: { max: 3, used: 2 }, d8: { max: 3, used: 3 } },
      { d10: { max: 3, used: 0 }, d8: { max: 3, used: 2 } },
    ],
    [
      'mixed dice skip a size with none spent',
      { d12: { max: 2, used: 0 }, d10: { max: 2, used: 1 }, d6: { max: 4, used: 4 } },
      { d12: { max: 2, used: 0 }, d10: { max: 2, used: 0 }, d6: { max: 4, used: 1 } },
    ],
    ['no hit dice get none back', {}, {}],
  ])('%s', (_label, before, after) => {
    expect(hitDiceAfterLongRest(hitDice(before))).toEqual(hitDice(after));
  });
});

describe('longRest', () => {
  it('restores HP, slots, half the hit dice and the resources, and lowers exhaustion', () => {
    const result = longRest({ ...tired, hitDice: hitDice({ d8: { max: 8, used: 6 } }) }, { wand: 3 });

    expect(result).toEqual({
      ok: true,
      character: {
        ...tired,
        hitPoints: { current: 31, max: 31, temporary: 0 },
        spellSlots: tired.spellSlots.map((slot) => ({ ...slot, used: 0 })),
        pactSlots: { count: 2, level: 3, used: 0 },
        hitDice: hitDice({ d8: { max: 8, used: 2 } }),
        resources: [
          { ...RESOURCES[0], used: 0 },
          { ...RESOURCES[1], used: 0 },
          { ...RESOURCES[2], used: 0 },
          { ...RESOURCES[3], used: 2 },
          { ...RESOURCES[4], used: 1 },
          RESOURCES[5],
        ],
        exhaustion: 1,
      },
    });
  });

  it('keeps conditions and concentration', () => {
    const result = longRest(tired, {});

    expect(result.ok && result.character).toMatchObject({ conditions: ['poisoned'], concentration: 'Bless' });
  });

  it('keeps HP above a lowered maximum', () => {
    const result = longRest({ ...tired, hitPoints: { current: 40, max: 31, temporary: 2 } }, {});

    expect(result.ok && result.character.hitPoints).toEqual({ current: 40, max: 31, temporary: 0 });
  });

  it('leaves exhaustion 0 at 0', () => {
    const result = longRest({ ...tired, exhaustion: 0 }, {});

    expect(result.ok && result.character.exhaustion).toBe(0);
  });

  it('is refused at 0 HP', () => {
    const down = { ...tired, hitPoints: { current: 0, max: 31, temporary: 5 } };

    expect(longRest(down, {})).toEqual({ ok: false, reason: 'noHitPoints' });
  });
});

describe('dawn', () => {
  it('brings back only dawn resources', () => {
    expect(dawn(tired, { wand: 4 }).resources).toEqual([
      RESOURCES[0],
      RESOURCES[1],
      RESOURCES[2],
      { ...RESOURCES[3], used: 1 },
      { ...RESOURCES[4], used: 1 },
      RESOURCES[5],
    ]);
  });

  it('leaves everything else alone', () => {
    expect({ ...dawn(tired, { wand: 1 }), resources: tired.resources }).toEqual(tired);
  });
});
