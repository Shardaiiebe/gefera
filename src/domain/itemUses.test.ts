import { describe, expect, it } from 'vitest';
import { newItem, type Item } from './inventory';
import { itemResourceOf, keptUses, releasedUses } from './itemUses';
import { parseName } from './name';
import type { Resource } from './play';

function item(id: string, patch: Partial<Item> = {}): Item {
  const name = parseName('Wand');
  if (!name.ok) {
    throw new Error('Invalid test name.');
  }
  const fields = {
    name: name.name,
    quantity: 1,
    weightHundredths: 0,
    value: { amount: 0, coin: 'gp' as const },
    notes: '',
    needsAttunement: false,
    isContainer: false,
    contentsWeightless: false,
  };
  return { ...newItem({ id, campaignId: 'k1', holder: { kind: 'character', id: 'pc' }, fields, libraryRef: null, now: 1 }), ...patch };
}

function resource(id: string, used: number): Resource {
  return { id, name: id, max: 3, used, pool: false, recovery: { on: 'dawn', amount: { kind: 'all' } }, source: id };
}

describe('itemResourceOf', () => {
  it('reads the item and key of an item resource', () => {
    expect(itemResourceOf('item:w1')).toEqual({ itemId: 'w1', key: null });
    expect(itemResourceOf('item:w1#daily')).toEqual({ itemId: 'w1', key: 'daily' });
    expect(itemResourceOf('item:w1#spell:misty-step')).toEqual({ itemId: 'w1', key: 'spell:misty-step' });
  });

  it('is null for a resource no item gives', () => {
    expect(itemResourceOf('srd-5.1:feature:channel-divinity-1-rest#channel-divinity')).toBeNull();
  });
});

describe('keptUses', () => {
  it('reads the charges and the other kept uses', () => {
    const wand = item('w1', { chargesUsed: 2, usesKept: { daily: 1 } });
    expect(keptUses(wand, null)).toBe(2);
    expect(keptUses(wand, 'daily')).toBe(1);
    expect(keptUses(wand, 'spell:fireball')).toBe(0);
  });
});

describe('releasedUses', () => {
  const wand = item('w1', { usesKept: { 'spell:fireball': 1 } });
  const cloak = item('c1');

  it('keeps the uses of item resources the character lost on their items', () => {
    const before = [resource('item:w1', 2), resource('item:w1#daily', 1), resource('item:w1#spell:fireball', 0), resource('item:c1#daily', 1)];
    const after = [resource('item:c1#daily', 1)];

    expect(releasedUses([wand, cloak], before, after, 9)).toEqual([{ ...wand, chargesUsed: 2, usesKept: { daily: 1 }, updatedAt: 9 }]);
  });

  it('leaves hand-made resources, resources still held and items no longer there alone', () => {
    const handMade = { ...resource('item:w1', 2), source: null };
    expect(releasedUses([wand], [handMade, resource('item:gone#daily', 1)], [], 9)).toEqual([]);
    expect(releasedUses([wand], [resource('item:w1', 2)], [resource('item:w1', 2)], 9)).toEqual([]);
  });
});
