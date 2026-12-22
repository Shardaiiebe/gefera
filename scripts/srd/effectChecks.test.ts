import { describe, expect, it } from 'vitest';
import type { FeatureEntry, ItemEntry } from '@/domain/pack';
import { entryBase } from './common';
import { coverageProblems, magicItemGear, unknownKeys, withEffects } from './effectChecks';

const feature = (slug: string, owner: FeatureEntry['owner']): FeatureEntry => ({
  ...entryBase('feature', slug, slug, [], []),
  owner,
  level: owner.type === 'class' || owner.type === 'subclass' ? 1 : null,
  parent: null,
  requires: null,
});

const item = (slug: string, gear: Pick<ItemEntry, 'weapon' | 'armor'>): ItemEntry => ({
  ...entryBase('item', slug, slug, [], []),
  category: 'weapon',
  weightHundredths: null,
  value: null,
  bundle: 1,
  isContainer: false,
  contentsWeightless: false,
  contents: [],
  focus: null,
  ...gear,
});

const longsword = item('longsword', {
  weapon: {
    class: 'martial',
    range: 'melee',
    damage: { dice: '1d8', type: 'slashing' },
    versatile: '1d10',
    properties: ['versatile'],
    reach: null,
    bonus: 0,
    base: null,
  },
  armor: null,
});

const plate = item('plate-armor', {
  weapon: null,
  armor: {
    category: 'heavy',
    base: 18,
    dexBonus: false,
    maxDex: null,
    strength: 15,
    stealthDisadvantage: true,
    bonus: 0,
  },
});

describe('coverageProblems', () => {
  const rage = withEffects(feature('rage', { type: 'class', slug: 'barbarian' }), [
    { kind: 'action', type: 'bonus' },
  ]);
  const dangerSense = feature('danger-sense', { type: 'class', slug: 'barbarian' });

  it('accepts a feature with effects and one with a text-only reason', () => {
    expect(coverageProblems([rage, dangerSense], { 'danger-sense': 'Advantage.' })).toEqual([]);
  });

  it('reports a class or subclass feature with neither effects nor a reason', () => {
    expect(coverageProblems([dangerSense, feature('frenzy', { type: 'subclass', slug: 'berserker' })], {})).toEqual([
      'danger-sense has no effects and no text-only reason.',
      'frenzy has no effects and no text-only reason.',
    ]);
  });

  it('reports a feature with effects and a reason', () => {
    expect(coverageProblems([rage], { rage: 'Text.' })).toEqual(['rage has effects and a text-only reason.']);
  });

  it('leaves racial and background features alone', () => {
    expect(coverageProblems([feature('elf-trance', { type: 'race', slug: 'elf' })], {})).toEqual([]);
  });
});

describe('magicItemGear', () => {
  it('copies the base weapon with the +N, the base slug, a damage type and extra properties', () => {
    expect(
      magicItemGear('sun-blade', [longsword], {
        'sun-blade': { item: 'longsword', bonus: 2, damageType: 'radiant', properties: ['finesse'] },
      }),
    ).toEqual({
      weapon: {
        class: 'martial',
        range: 'melee',
        damage: { dice: '1d8', type: 'radiant' },
        versatile: '1d10',
        properties: ['versatile', 'finesse'],
        reach: null,
        bonus: 2,
        base: 'longsword',
      },
      armor: null,
    });
  });

  it('copies the base armour with the +N', () => {
    expect(magicItemGear('dwarven-plate', [plate], { 'dwarven-plate': { item: 'plate-armor', bonus: 2 } })).toEqual({
      weapon: null,
      armor: { ...plate.armor, bonus: 2 },
    });
  });

  it('gives an item without a base no weapon or armour data', () => {
    expect(magicItemGear('defender', [longsword], {})).toEqual({ weapon: null, armor: null });
  });

  it('refuses a base that is no weapon or armour, or no item', () => {
    const rope = item('rope', { weapon: null, armor: null });
    expect(() => magicItemGear('rope-of-climbing', [rope], { 'rope-of-climbing': { item: 'rope', bonus: 0 } })).toThrow(
      'rope-of-climbing names rope, which is no weapon or armour.',
    );
    expect(() => magicItemGear('x', [], { x: { item: 'katana', bonus: 1 } })).toThrow(
      'x names katana, which is no weapon or armour.',
    );
  });
});

describe('unknownKeys', () => {
  it('lists the keys that name no known entry', () => {
    expect(unknownKeys(['rage', 'rgae'], new Set(['rage']))).toEqual(['rgae']);
  });
});
