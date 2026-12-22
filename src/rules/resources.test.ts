import { describe, expect, it } from 'vitest';
import { newCharacter, type Character } from '@/domain/character';
import { parseName } from '@/domain/name';
import type { Recovery, Resource } from '@/domain/play';
import { amountsNeeded, recoverByHand, recoverResources, recoveryOn, resourceLeft, spendCosts, spendResource } from './resources';

const parsed = parseName('Veylan');
if (!parsed.ok) {
  throw new Error('Invalid test name');
}

function resource(id: string, recovery: Recovery, used = 0, max = 4, pool = false): Resource {
  return { id, name: id, max, used, pool, recovery, source: null };
}

const all = { kind: 'all' } as const;
const entered = { kind: 'entered' } as const;

const character: Character = {
  ...newCharacter({ id: 'c1', campaignId: 'k1', name: parsed.name, now: 1 }),
  resources: [
    resource('ki', { on: 'shortRest', amount: all }, 1, 5, true),
    resource('rage', { on: 'longRest', amount: all, onShortRest: null }, 2, 3),
  ],
};

describe('spendResource', () => {
  it('uses one or more and leaves the others', () => {
    const result = spendResource(character, 'ki', 3);

    expect(result.ok && result.character.resources.map((entry) => entry.used)).toEqual([4, 2]);
  });

  it('uses the last one', () => {
    const result = spendResource(character, 'rage', 1);

    expect(result.ok && result.character.resources[1]?.used).toBe(3);
  });

  it('refuses more than is left', () => {
    expect(spendResource(character, 'ki', 5)).toEqual({ ok: false, reason: 'notEnough' });
    expect(spendResource(character, 'rage', 2)).toEqual({ ok: false, reason: 'notEnough' });
  });

  it.each([0, -1, 1.5, Number.NaN])('refuses an amount of %s', (amount) => {
    expect(spendResource(character, 'ki', amount)).toEqual({ ok: false, reason: 'invalidAmount' });
  });

  it('throws for an unknown resource', () => {
    expect(() => spendResource(character, 'missing', 1)).toThrow('Resource missing does not exist.');
  });
});

describe('spendCosts', () => {
  it('spends every cost at once', () => {
    const result = spendCosts(character, [
      { id: 'ki', amount: 2 },
      { id: 'rage', amount: 1 },
    ]);

    expect(result.ok && result.character.resources.map((entry) => entry.used)).toEqual([3, 3]);
  });

  it('spends none when one cost is short', () => {
    expect(
      spendCosts(character, [
        { id: 'ki', amount: 1 },
        { id: 'rage', amount: 2 },
      ]),
    ).toEqual({ ok: false, reason: 'notEnough' });
    expect(spendCosts(character, [{ id: 'ki', amount: 0 }])).toEqual({ ok: false, reason: 'invalidAmount' });
  });
});

describe('recoverByHand', () => {
  function usedAfter(from: Character, id: string, amount: number | 'all'): number | undefined {
    const result = recoverByHand(from, id, amount);
    return result.ok ? result.character.resources.find((entry) => entry.id === id)?.used : undefined;
  }

  it('recovers an amount, never below 0 used, or all', () => {
    expect(usedAfter(character, 'rage', 1)).toBe(1);
    expect(usedAfter(character, 'rage', 5)).toBe(0);
    expect(usedAfter(character, 'ki', 'all')).toBe(0);
  });

  it('works on a resource that never recovers by itself', () => {
    const wishes = { ...character, resources: [resource('wish', { on: 'manual' }, 3, 3)] };
    expect(usedAfter(wishes, 'wish', 1)).toBe(2);
  });

  it.each([0, -1, 1.5, Number.NaN])('refuses an amount of %s', (amount) => {
    expect(recoverByHand(character, 'rage', amount)).toEqual({ ok: false, reason: 'invalidAmount' });
  });

  it('throws for an unknown resource', () => {
    expect(() => recoverByHand(character, 'missing', 'all')).toThrow('Resource missing does not exist.');
  });
});

describe('resourceLeft', () => {
  it('is the maximum minus the used ones', () => {
    expect(resourceLeft(resource('a', { on: 'manual' }, 1, 4))).toBe(3);
  });
});

describe('recoveryOn', () => {
  const shortRest = resource('short', { on: 'shortRest', amount: all });
  const longRest = resource('long', { on: 'longRest', amount: all, onShortRest: null });
  const restoring = resource('points', { on: 'longRest', amount: all, onShortRest: 4 });
  const dawn = resource('wand', { on: 'dawn', amount: entered });
  const manual = resource('wishes', { on: 'manual' });

  it.each<[string, Resource, 'shortRest' | 'longRest' | 'dawn', unknown]>([
    ['a short-rest resource on a short rest', shortRest, 'shortRest', all],
    ['a short-rest resource on a long rest', shortRest, 'longRest', all],
    ['a short-rest resource at dawn', shortRest, 'dawn', null],
    ['a long-rest resource on a short rest', longRest, 'shortRest', null],
    ['a long-rest resource on a long rest', longRest, 'longRest', all],
    ['a long-rest resource at dawn', longRest, 'dawn', null],
    ['a long-rest resource with some back on a short rest', restoring, 'shortRest', { kind: 'fixed', amount: 4 }],
    ['that resource on a long rest', restoring, 'longRest', all],
    ['a dawn resource on a short rest', dawn, 'shortRest', null],
    ['a dawn resource on a long rest', dawn, 'longRest', entered],
    ['a dawn resource at dawn', dawn, 'dawn', entered],
    ['a manual resource on a long rest', manual, 'longRest', null],
    ['a manual resource at dawn', manual, 'dawn', null],
  ])('%s', (_label, entry, event, expected) => {
    expect(recoveryOn(entry, event)).toEqual(expected);
  });
});

describe('recoverResources', () => {
  const resources = [
    resource('all', { on: 'shortRest', amount: all }, 3),
    resource('fixed', { on: 'shortRest', amount: { kind: 'fixed', amount: 2 } }, 3),
    resource('fixedMore', { on: 'shortRest', amount: { kind: 'fixed', amount: 5 } }, 3),
    resource('rolled', { on: 'dawn', amount: entered }, 4, 7),
    resource('long', { on: 'longRest', amount: all, onShortRest: 4 }, 6, 20),
  ];

  it('gives back all, a set number or the entered amount, never below 0 used', () => {
    expect(recoverResources(resources, 'longRest', { rolled: 3 }).map((entry) => entry.used)).toEqual([0, 1, 0, 1, 0]);
  });

  it('caps an entered amount at what was used and treats a missing one as 0', () => {
    expect(recoverResources(resources, 'dawn', { rolled: 9 })[3]?.used).toBe(0);
    expect(recoverResources(resources, 'dawn', {})[3]?.used).toBe(4);
    expect(recoverResources(resources, 'dawn', { rolled: -2 })[3]?.used).toBe(4);
  });

  it('leaves untouched resources as they were', () => {
    const recovered = recoverResources(resources, 'dawn', { rolled: 1 });
    expect(recovered[0]).toBe(resources[0]);
    expect(recovered[4]).toBe(resources[4]);
  });
});

describe('amountsNeeded', () => {
  const withEntered: Character = {
    ...character,
    resources: [
      resource('wand', { on: 'dawn', amount: entered }, 2),
      resource('fullWand', { on: 'dawn', amount: entered }, 0),
      resource('sleep', { on: 'longRest', amount: entered, onShortRest: null }, 1),
      resource('song', { on: 'shortRest', amount: entered }, 1),
      resource('ki', { on: 'shortRest', amount: all }, 1),
    ],
  };
  const ids = (event: 'shortRest' | 'longRest' | 'dawn') => amountsNeeded(withEntered, event).map((entry) => entry.id);

  it('lists the used resources that need an amount for each event', () => {
    expect(ids('shortRest')).toEqual(['song']);
    expect(ids('longRest')).toEqual(['wand', 'sleep', 'song']);
    expect(ids('dawn')).toEqual(['wand']);
  });
});
