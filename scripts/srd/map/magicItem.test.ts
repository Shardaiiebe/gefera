import { describe, expect, it } from 'vitest';
import type { RawMagicItem } from '../source';
import { chargesOf, mapMagicItem } from './magicItem';

const raw: RawMagicItem = {
  index: 'wand-of-sparks',
  name: 'Wand of Sparks',
  equipment_category: { index: 'wand', name: 'Wand' },
  rarity: { name: 'Very Rare' },
  variants: [],
  variant: false,
  desc: [
    'Wand, very rare (requires attunement by a wizard)',
    'This wand has 7 charges.',
    'The wand regains 1d6 + 1 expended charges daily at dawn.',
  ],
};

describe('mapMagicItem', () => {
  it('reads kind, rarity, attunement and charges, and keeps the type line as a fact', () => {
    expect(mapMagicItem(raw, 'wands')).toEqual({
      id: 'srd-5.1:magic-item:wand-of-sparks',
      name: 'Wand of Sparks',
      edition: '2014',
      source: { book: 'SRD 5.1', page: null },
      rule: null,
      effects: [],
      facts: [{ label: 'Type', value: 'Wand, very rare (requires attunement by a wizard)' }],
      text: [
        { kind: 'paragraph', lead: null, text: 'This wand has 7 charges.' },
        { kind: 'paragraph', lead: null, text: 'The wand regains 1d6 + 1 expended charges daily at dawn.' },
      ],
      kind: 'wand',
      rarity: 'very-rare',
      attunement: { required: true, by: 'a wizard' },
      charges: { max: 7, recovery: { on: 'dawn', amount: { kind: 'entered' } } },
      weightHundredths: null,
      isContainer: false,
      contentsWeightless: false,
      variantOf: 'wands',
      weapon: null,
      armor: null,
    });
  });

  it('reads attunement without a requirement, and none at all', () => {
    expect(mapMagicItem({ ...raw, desc: ['Ring, rare (requires attunement)'] }, null).attunement).toEqual({
      required: true,
      by: null,
    });
    expect(mapMagicItem({ ...raw, desc: ['Potion, common'] }, null).attunement).toEqual({ required: false, by: null });
  });

  it('reads attunement with a condition that is not a "by" requirement (Ring of Shooting Stars)', () => {
    expect(
      mapMagicItem({ ...raw, desc: ['Ring, very rare (requires attunement outdoors at night)'] }, null).attunement,
    ).toEqual({ required: true, by: null });
  });

  it('files magic ammunition under weapons', () => {
    expect(mapMagicItem({ ...raw, equipment_category: { index: 'ammunition', name: 'Ammunition' } }, null).kind).toBe(
      'weapon',
    );
  });
});

describe('chargesOf', () => {
  it('reads a fixed, an "all" and a missing dawn recovery', () => {
    expect(chargesOf('It has 3 charges. It regains 1 expended charge daily at dawn.')).toEqual({
      max: 3,
      recovery: { on: 'dawn', amount: { kind: 'fixed', amount: 1 } },
    });
    expect(chargesOf('They have 3 charges. The lenses regain all expended charges daily at dawn.')).toEqual({
      max: 3,
      recovery: { on: 'dawn', amount: { kind: 'all' } },
    });
    expect(chargesOf('You can expend 1 of its 3 charges to cast wish.')).toEqual({
      max: 3,
      recovery: { on: 'manual' },
    });
    expect(chargesOf('The cube starts with 36 charges, and it regains 1d20 expended charges daily at dawn.')).toEqual({
      max: 36,
      recovery: { on: 'dawn', amount: { kind: 'entered' } },
    });
  });

  it('gives no charges when the number is rolled or missing', () => {
    expect(chargesOf('The sword has 1d8 + 1 charges.')).toBeNull();
    expect(chargesOf('A plain cloak.')).toBeNull();
  });
});
