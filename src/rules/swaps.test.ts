import { describe, expect, it } from 'vitest';
import type { Effect } from '@/domain/effects';
import { anyTimeChoices, sameGroup, swapApplies, swappedPicks, swapRules, unswappedPicks, unswappedStepPicks, type SwapRule } from './swaps';

const fixed = { kind: 'fixed', value: 1 } as const;
const invocations: Effect = { kind: 'choose', id: 'invocations', count: fixed, of: { type: 'feature', from: 'children' }, swap: 'eachLevel' };
const pactBoon: Effect = { kind: 'choose', id: 'option', count: fixed, of: { type: 'feature', from: 'children' } };

describe('swapRules', () => {
  const keys = ['srd:feature:eldritch-invocations#invocations', 'srd:feature:pact-boon#option', 'book:feature:pact-boon#option'];

  it('takes a choice with swap, by its own key', () => {
    expect(
      swapRules(
        [
          { effect: invocations, entryId: 'srd:feature:eldritch-invocations', entryName: 'Eldritch Invocations', classId: 'srd:class:warlock', take: 1 },
          { effect: pactBoon, entryId: 'srd:feature:pact-boon', entryName: 'Pact Boon', classId: 'srd:class:warlock', take: 1 },
        ],
        keys,
      ),
    ).toEqual([{ target: { kind: 'choice', key: 'srd:feature:eldritch-invocations#invocations' }, at: 'eachLevel', classId: 'srd:class:warlock', group: null }]);
  });

  it("points a swap effect at a repeatable feat's later takes too", () => {
    const effect: Effect = { kind: 'swap', of: 'adept#option', at: 'asiLevels' };
    const takes = ['book:feat:adept#option', 'book:feat:adept#option#2', 'book:feat:adept#other#2'];
    expect(swapRules([{ effect, entryId: 'x', entryName: 'X', classId: null, take: 1 }], takes).map((rule) => rule.target)).toEqual([
      { kind: 'choice', key: 'book:feat:adept#option' },
      { kind: 'choice', key: 'book:feat:adept#option#2' },
    ]);
  });

  it("takes a repeatable feat's later take by that take's key", () => {
    expect(swapRules([{ effect: invocations, entryId: 'book:feat:adept', entryName: 'Adept', classId: null, take: 2 }], [])).toEqual([
      { target: { kind: 'choice', key: 'book:feat:adept#invocations#2' }, at: 'eachLevel', classId: null, group: null },
    ]);
  });

  it('points a swap effect at every held choice of that slug and id, in any pack', () => {
    const effect: Effect = { kind: 'swap', of: 'pact-boon#option', at: 'asiLevels' };
    const reshaping = { entryId: 'test-options:feature:warlock-pact-reshaping', entryName: 'Pact Reshaping', classId: 'srd:class:warlock', take: 1 };
    expect(swapRules([{ effect, ...reshaping }], keys)).toEqual([
      { target: { kind: 'choice', key: 'srd:feature:pact-boon#option' }, at: 'asiLevels', classId: 'srd:class:warlock', group: null },
      { target: { kind: 'choice', key: 'book:feature:pact-boon#option' }, at: 'asiLevels', classId: 'srd:class:warlock', group: null },
    ]);
    expect(swapRules([{ effect: { ...effect, of: 'pact-boon#missing' }, entryId: 'x', entryName: 'X', classId: null, take: 1 }], keys)).toEqual([]);
  });

  it('gives a cantrip swap to the holder class only', () => {
    const effect: Effect = { kind: 'swap', of: 'cantrips', at: 'asiLevels' };
    expect(swapRules([{ effect, entryId: 'x', entryName: 'X', classId: 'srd:class:cleric', take: 1 }], [])).toEqual([
      { target: { kind: 'cantrips', classId: 'srd:class:cleric' }, at: 'asiLevels', classId: 'srd:class:cleric', group: null },
    ]);
    expect(swapRules([{ effect, entryId: 'x', entryName: 'X', classId: null, take: 1 }], [])).toEqual([]);
  });

  it("keeps a swap's group with its holder, so two holders' groups of the same id stay apart", () => {
    const grouped = (of: string): Effect => ({ kind: 'swap', of, at: 'asiLevels', group: 'reshaping' });
    const holder = { entryId: 'test-options:feature:warlock-pact-reshaping', entryName: 'Pact Reshaping', classId: 'srd:class:warlock', take: 1 };
    const rules = swapRules([{ effect: grouped('cantrips'), ...holder }, { effect: grouped('pact-boon#option'), ...holder }], keys);
    const group = { holder: holder.entryId, name: 'Pact Reshaping', id: 'reshaping' };
    expect(rules.map((rule) => rule.group)).toEqual([group, group, group]);
    expect(sameGroup(group, { ...group, holder: 'test-options:feature:sorcerer-arcane-reshaping' })).toBe(false);
    expect(sameGroup(group, null)).toBe(false);
  });
});

describe('swapApplies', () => {
  const rule = (at: SwapRule['at'], classId: string | null = 'warlock'): SwapRule => ({ target: { kind: 'choice', key: 'k' }, at, classId, group: null });
  const level = { classId: 'warlock', classLevel: 6, asiLevels: [4, 8, 12, 16, 19], gained: false };

  it('holds at each level of the class, its improvement levels, or where the choice takes more picks', () => {
    expect(swapApplies(rule('eachLevel'), level)).toBe(true);
    expect(swapApplies(rule('eachLevel'), { ...level, classId: 'fighter' })).toBe(false);
    expect(swapApplies(rule('asiLevels'), level)).toBe(false);
    expect(swapApplies(rule('asiLevels'), { ...level, classLevel: 8 })).toBe(true);
    expect(swapApplies(rule('newPicks'), level)).toBe(false);
    expect(swapApplies(rule('newPicks'), { ...level, gained: true })).toBe(true);
  });

  it('counts any class for a choice outside a class', () => {
    expect(swapApplies(rule('asiLevels', null), { ...level, classId: 'fighter', classLevel: 4 })).toBe(true);
  });

  it('never holds on level-up for a pick changed any time', () => {
    expect(swapApplies(rule('anyTime'), level)).toBe(false);
    expect(swapApplies(rule('anyTime'), { ...level, classLevel: 8, gained: true })).toBe(false);
  });
});

describe('anyTimeChoices', () => {
  it('lists the choices a pick can be changed in at any time', () => {
    const rules: SwapRule[] = [
      { target: { kind: 'choice', key: 'model' }, at: 'anyTime', classId: 'tinker', group: null },
      { target: { kind: 'choice', key: 'aura' }, at: 'eachLevel', classId: 'barbarian', group: null },
      { target: { kind: 'cantrips', classId: 'cleric' }, at: 'asiLevels', classId: 'cleric', group: null },
    ];
    expect(anyTimeChoices(rules)).toEqual(new Set(['model']));
  });
});

describe('swappedPicks', () => {
  it('replaces a held pick by one not held, and undoes it', () => {
    expect(swappedPicks(['a', 'b'], { out: 'a', in: 'c' })).toEqual(['c', 'b']);
    expect(swappedPicks(['a', 'b'], { out: 'a', in: 'b' })).toEqual(['a', 'b']);
    expect(swappedPicks(['a', 'b'], { out: 'x', in: 'c' })).toEqual(['a', 'b']);
    expect(swappedPicks(['a', 'b'], { out: 'a', in: null })).toEqual(['a', 'b']);
    expect(swappedPicks(['a'], undefined)).toEqual(['a']);
    expect(unswappedPicks(['c', 'b', 'd'], { out: 'a', in: 'c' })).toEqual(['a', 'b', 'd']);
    expect(unswappedPicks(['b'], { out: 'a', in: 'c' })).toEqual(['b']);
  });
});

describe('unswappedStepPicks', () => {
  const swap = { out: 'a', in: 'c' };

  it("stores a step's picks without the swap while the swapped-in option is picked", () => {
    expect(unswappedStepPicks(['c', 'b', 'd'], swap)).toEqual({ picks: ['a', 'b', 'd'], swap });
    expect(unswappedStepPicks(['b'], undefined)).toEqual({ picks: ['b'], swap: undefined });
    expect(unswappedStepPicks(['b'], { out: 'a', in: null })).toEqual({ picks: ['b'], swap: { out: 'a', in: null } });
  });

  it("keeps the replaced pick and the swap's out when the swapped-in option is dropped", () => {
    expect(unswappedStepPicks(['b'], swap)).toEqual({ picks: ['b', 'a'], swap: { out: 'a', in: null } });
  });

  it('ends the swap when the replaced pick is picked again', () => {
    expect(unswappedStepPicks(['c', 'b', 'a'], swap)).toEqual({ picks: ['c', 'b', 'a'], swap: undefined });
  });
});
