import { describe, expect, it } from 'vitest';
import { newCharacter, type Character } from '@/domain/character';
import { PLAY_LIMITS, type Resource } from '@/domain/play';
import { testName } from './testLibrary';
import { changeStatePick, endState, startState } from './states';

const rage: Resource = {
  id: 'x:feature:rage#rage',
  name: 'Rage',
  max: 2,
  used: 1,
  pool: false,
  recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null },
  source: 'x:feature:rage#rage',
};

const brom: Character = { ...newCharacter({ id: 'brom', campaignId: 'k1', name: testName('Brom'), now: 1 }), resources: [rage] };

describe('startState', () => {
  it('spends the costs and begins the state in one change', () => {
    expect(startState(brom, 'x:feature:rage#raging', [{ id: rage.id, amount: 1 }])).toEqual({
      ok: true,
      character: { ...brom, resources: [{ ...rage, used: 2 }], states: ['x:feature:rage#raging'] },
    });
  });

  it('begins a state that costs nothing, once', () => {
    const winged = startState(brom, 'x#wings', []);
    expect(winged).toEqual({ ok: true, character: { ...brom, states: ['x#wings'] } });
    expect(winged.ok && startState(winged.character, 'x#wings', [])).toEqual(winged);
  });

  it('keeps the option picked when the state starts', () => {
    expect(startState(brom, 'x#form', [], 'x-form-spring')).toEqual({
      ok: true,
      character: { ...brom, states: ['x#form'], statePicks: { 'x#form': 'x-form-spring' } },
    });
  });

  it('changes nothing when a cost is short or the limit is reached', () => {
    expect(startState({ ...brom, resources: [{ ...rage, used: 2 }] }, 'x#raging', [{ id: rage.id, amount: 1 }])).toEqual({ ok: false, reason: 'notEnough' });
    const full = { ...brom, states: Array.from({ length: PLAY_LIMITS.statesMax }, (_, index) => `x#${String(index)}`) };
    expect(startState(full, 'x#one-more', [])).toEqual({ ok: false, reason: 'tooMany' });
  });
});

describe('changeStatePick', () => {
  it('replaces the option without a cost', () => {
    const guised = { ...brom, states: ['x#form'], statePicks: { 'x#form': 'x-form-spring' } };
    expect(changeStatePick(guised, 'x#form', 'x-form-winter')).toEqual({ ...guised, statePicks: { 'x#form': 'x-form-winter' } });
  });
});

describe('endState', () => {
  it('ends the state and leaves the rest alone', () => {
    const raging = { ...brom, states: ['x#raging', 'x#wings'] };
    expect(endState(raging, 'x#raging', [])).toEqual({ ...brom, states: ['x#wings'] });
    expect(endState(brom, 'x#raging', [])).toEqual(brom);
  });

  it('ends the states within it, however deep, with their picks', () => {
    const declared = [
      { id: 'x#raging', within: null },
      { id: 'x#form', within: 'x#raging' },
      { id: 'x#deeper', within: 'x#form' },
      { id: 'x#wings', within: null },
    ];
    const raging = { ...brom, states: ['x#raging', 'x#form', 'x#deeper', 'x#wings'], statePicks: { 'x#form': 'x-form-bite', 'x#wings': 'x-wings-big' } };
    expect(endState(raging, 'x#raging', declared)).toEqual({ ...brom, states: ['x#wings'], statePicks: { 'x#wings': 'x-wings-big' } });
    expect(endState(raging, 'x#form', declared)).toEqual({ ...raging, states: ['x#raging', 'x#wings'], statePicks: { 'x#wings': 'x-wings-big' } });
  });
});
