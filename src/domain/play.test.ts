import { describe, expect, it } from 'vitest';
import { newCharacter, type Character } from './character';
import { parseName } from './name';
import {
  emptyPlayFields,
  playStateOf,
  settledDeathSaves,
  slotAt,
  totalHitDice,
  withPlayState,
  type PlayState,
  type Resource,
} from './play';

const parsed = parseName('Veylan');
if (!parsed.ok) {
  throw new Error('Invalid test name');
}

const resource = (id: string, max: number, used: number): Resource => ({
  id,
  name: id,
  max,
  used,
  pool: false,
  source: null,
  recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null },
});

const character: Character = {
  ...newCharacter({ id: 'c1', campaignId: 'k1', name: parsed.name, now: 1 }),
  hitPoints: { current: 10, max: 20, temporary: 3 },
  spellSlots: emptyPlayFields().spellSlots.map((slot, index) => (index < 2 ? { max: 3, used: 1 } : slot)),
  pactSlots: { count: 2, level: 2, used: 1 },
  resources: [resource('a', 3, 1), resource('b', 5, 0)],
  hitDice: { ...emptyPlayFields().hitDice, d8: { max: 4, used: 2 } },
  conditions: ['poisoned'],
  exhaustion: 1,
  concentration: 'Bless',
  states: ['x:feature:rage#raging'],
};

describe('emptyPlayFields', () => {
  it('has nine empty slot levels, no pact slots and no hit dice', () => {
    const empty = emptyPlayFields();

    expect(empty.spellSlots).toHaveLength(9);
    expect(empty.spellSlots.every((slot) => slot.max === 0 && slot.used === 0)).toBe(true);
    expect(empty.pactSlots).toEqual({ count: 0, level: 1, used: 0 });
    expect(totalHitDice(empty.hitDice)).toBe(0);
    expect(empty).toMatchObject({ spells: [], resources: [], conditions: [], exhaustion: 0, concentration: null });
  });
});

describe('slotAt', () => {
  it('finds the slot of a level and gives an empty one outside 1 to 9', () => {
    expect(slotAt(character.spellSlots, 2)).toEqual({ max: 3, used: 1 });
    expect(slotAt(character.spellSlots, 0)).toEqual({ max: 0, used: 0 });
    expect(slotAt(character.spellSlots, 10)).toEqual({ max: 0, used: 0 });
  });
});

describe('settledDeathSaves', () => {
  const saves = { successes: 2, failures: 1 };

  it('clears death saves above 0 HP and keeps them at 0 HP', () => {
    expect(settledDeathSaves({ current: 1 }, saves)).toEqual({ successes: 0, failures: 0 });
    expect(settledDeathSaves({ current: 0 }, saves)).toBe(saves);
  });
});

describe('playStateOf and withPlayState', () => {
  it('round-trips every play value', () => {
    expect(withPlayState(character, playStateOf(character))).toEqual(character);
  });

  it('sets the play values and leaves the build alone', () => {
    const state: PlayState = {
      hitPoints: { current: 4, temporary: 0 },
      slotsUsed: [3, 0, 0, 0, 0, 0, 0, 0, 0],
      extraSlots: [0, 0, 1, 0, 0, 0, 0, 0, 0],
      pactSlotsUsed: 2,
      resourcesUsed: { a: 3, b: 2 },
      hitDiceUsed: { d6: 0, d8: 4, d10: 0, d12: 0 },
      deathSaves: { successes: 0, failures: 0 },
      conditions: ['prone', 'blinded'],
      exhaustion: 3,
      concentration: null,
      states: ['x:feature:blade-hum#hum', 'x:feature:blade-hum#hum'],
      statePicks: { 'x:feature:guise#form': 'guise-form-spring' },
      formHitPoints: { current: 19 },
      recentForms: ['wolf', 'brown-bear'],
    };

    expect(withPlayState(character, state)).toEqual({
      ...character,
      hitPoints: { current: 4, max: 20, temporary: 0 },
      spellSlots: character.spellSlots.map((slot, index) => (index === 0 ? { max: 3, used: 3 } : { ...slot, used: 0 })),
      extraSlots: [0, 0, 1, 0, 0, 0, 0, 0, 0],
      pactSlots: { count: 2, level: 2, used: 2 },
      resources: [resource('a', 3, 3), resource('b', 5, 2)],
      hitDice: { ...character.hitDice, d8: { max: 4, used: 4 } },
      conditions: ['prone', 'blinded'],
      exhaustion: 3,
      concentration: null,
      states: ['x:feature:blade-hum#hum'],
      statePicks: { 'x:feature:guise#form': 'guise-form-spring' },
      formHitPoints: { current: 19 },
      recentForms: ['wolf', 'brown-bear'],
    });
  });

  it('ignores unknown resources and keeps the use of resources the state lacks', () => {
    const state = { ...playStateOf(character), resourcesUsed: { gone: 1, b: 4 } };

    expect(withPlayState(character, state).resources).toEqual([resource('a', 3, 1), resource('b', 5, 4)]);
  });

  it('clamps uses to the maximums', () => {
    const state: PlayState = {
      ...playStateOf(character),
      slotsUsed: [9, -1, 5, 0, 0, 0, 0, 0, 0],
      extraSlots: [-1, 12, 2, 0, 0, 0, 0, 0, 0],
      pactSlotsUsed: 7,
      resourcesUsed: { a: 10 },
      hitDiceUsed: { d6: 2, d8: 9, d10: 0, d12: 0 },
    };
    const result = withPlayState(character, state);

    expect(result.spellSlots.slice(0, 3)).toEqual([
      { max: 3, used: 3 },
      { max: 3, used: 0 },
      { max: 0, used: 0 },
    ]);
    expect(result.extraSlots.slice(0, 3)).toEqual([0, 9, 2]);
    expect(result.pactSlots.used).toBe(2);
    expect(result.resources[0]?.used).toBe(3);
    expect(result.hitDice.d6).toEqual({ max: 0, used: 0 });
    expect(result.hitDice.d8).toEqual({ max: 4, used: 4 });
  });

  it('clears death saves when HP is above 0 and drops repeated conditions', () => {
    const state: PlayState = {
      ...playStateOf(character),
      deathSaves: { successes: 1, failures: 2 },
      conditions: ['prone', 'prone'],
    };
    const result = withPlayState(character, state);

    expect(result.deathSaves).toEqual({ successes: 0, failures: 0 });
    expect(result.conditions).toEqual(['prone']);
    expect(
      withPlayState(character, { ...state, hitPoints: { current: 0, temporary: 0 } }).deathSaves,
    ).toEqual({ successes: 1, failures: 2 });
  });

  it('copies the values it reads', () => {
    const state = playStateOf(character);
    state.conditions.push('stunned');
    state.deathSaves.failures = 3;

    expect(character.conditions).toEqual(['poisoned']);
    expect(character.deathSaves.failures).toBe(0);
  });
});
