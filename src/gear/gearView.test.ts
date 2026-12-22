import { describe, expect, it } from 'vitest';
import type { Holder, Item } from '@/domain/inventory';
import { libraryRefOf } from '@/domain/pack';
import { testLibrary } from '@/rules/testLibrary';
import { i18n } from '@/i18n/i18n';
import {
  armorWarningText,
  containerTotal,
  focusOutcome,
  gearEntries,
  itemWeight,
  madeForOffers,
  offersEquip,
  offersMadeFor,
  ownerHolder,
  quantityText,
  toggledMadeFor,
  waitsForRules,
  weightText,
} from './gearView';

const onVeylan: Holder = { kind: 'character', id: 'veylan' };
const inBackpack: Holder = { kind: 'container', id: 'backpack' };

function item(id: string, holder: Holder, patch: Partial<Item> = {}): Item {
  return {
    id,
    campaignId: 'k1',
    holder,
    name: id,
    quantity: 1,
    weightHundredths: 0,
    value: { amount: 0, coin: 'gp' },
    notes: '',
    needsAttunement: false,
    attuned: false,
    equipped: false,
    gear: null,
    chargesUsed: 0,
    usesKept: {},
    madeFor: [],
    isContainer: false,
    contentsWeightless: false,
    libraryRef: null,
    createdAt: 1,
    updatedAt: 1,
    ...patch,
  };
}

const backpack = item('backpack', onVeylan, { isContainer: true, weightHundredths: 500 });
const rope = item('rope', onVeylan, { weightHundredths: 1000 });
const torches = item('torches', inBackpack, { quantity: 10, weightHundredths: 100 });
const rations = item('rations', inBackpack, { quantity: 2, weightHundredths: 200 });

describe('gearEntries', () => {
  it('lists the items on the character in order, each container with its contents', () => {
    expect(gearEntries(onVeylan, [backpack, rope, torches, rations])).toEqual([
      { item: backpack, contents: [torches, rations] },
      { item: rope, contents: [] },
    ]);
  });

  it('lists what is left at a place', () => {
    const atInn: Holder = { kind: 'place', id: 'inn' };
    const chest = item('chest', atInn, { isContainer: true });
    const gold = item('gold', { kind: 'container', id: 'chest' });
    expect(gearEntries(atInn, [rope, chest, gold])).toEqual([{ item: chest, contents: [gold] }]);
  });

  it('leaves out items held by someone else', () => {
    expect(gearEntries(onVeylan, [item('coin', { kind: 'character', id: 'hesk' })])).toEqual([]);
  });
});

describe('ownerHolder', () => {
  it('holds a character or a place', () => {
    expect(ownerHolder({ kind: 'character', id: 'veylan', name: 'Veylan', attunementLimit: 3 })).toEqual(onVeylan);
    expect(ownerHolder({ kind: 'place', id: 'inn', name: 'Inn' })).toEqual({ kind: 'place', id: 'inn' });
  });
});

describe('weights', () => {
  it('multiplies by the quantity', () => {
    expect(itemWeight(torches)).toBe(1000);
  });

  it('adds the contents to a container', () => {
    expect(containerTotal({ item: backpack, contents: [torches, rations] })).toBe(1900);
  });

  it('counts only the container when its contents weigh nothing', () => {
    expect(containerTotal({ item: { ...backpack, contentsWeightless: true }, contents: [torches] })).toBe(500);
  });

  it('shows nothing for zero and pounds otherwise', () => {
    expect(weightText(0)).toBeNull();
    expect(weightText(4250)).toBe('42.5');
  });
});

describe('quantityText', () => {
  it('shows a quantity above one only', () => {
    expect(quantityText(1)).toBeNull();
    expect(quantityText(3)).toBe('3');
  });
});

describe('focusOutcome', () => {
  it('waits until the item shows up where it was sent', () => {
    expect(focusOutcome('rope', inBackpack, [rope])).toBe('wait');
    expect(focusOutcome('rope', inBackpack, [{ ...rope, holder: inBackpack }])).toBe('item');
  });

  it('goes to the heading once the item left', () => {
    expect(focusOutcome('rope', { kind: 'character', id: 'hesk' }, [backpack])).toBe('heading');
  });

  it('waits for a deleted item to disappear', () => {
    expect(focusOutcome('rope', null, [rope])).toBe('wait');
    expect(focusOutcome('rope', null, [])).toBe('heading');
  });
});

describe('offersEquip', () => {
  const library = testLibrary();
  const veylan = { kind: 'character', id: 'veylan', name: 'Veylan', attunementLimit: 3 } as const;
  const inn = { kind: 'place', id: 'inn', name: 'The Inn' } as const;
  const rapierEntry = library.bySlug('item', 'rapier');
  if (rapierEntry === undefined) {
    throw new Error('The test library has a rapier.');
  }
  const rapier = item('rapier', onVeylan, { gear: { weapon: rapierEntry.entry.weapon, armor: null } });
  const oldRapier = item('old-rapier', onVeylan, { libraryRef: libraryRefOf(rapierEntry) });

  it('offers Equip on a weapon the character holds outside a container, and Unequip on what is equipped', () => {
    expect(offersEquip(rapier, veylan, undefined)).toBe(true);
    expect(offersEquip({ ...rapier, holder: inBackpack }, veylan, undefined)).toBe(false);
    expect(offersEquip(rope, veylan, undefined)).toBe(false);
    expect(offersEquip({ ...rapier, holder: { kind: 'place', id: 'inn' } }, inn, undefined)).toBe(false);
    expect(offersEquip({ ...rope, equipped: true }, veylan, undefined)).toBe(true);
  });

  it('offers Equip on an item picked before items had gear once the library gives it some', () => {
    expect(offersEquip(oldRapier, veylan, undefined)).toBe(false);
    expect(offersEquip(oldRapier, veylan, library)).toBe(true);
  });
});

describe('waitsForRules', () => {
  const loading = { automated: true, library: undefined };

  it('holds Equip, and every control of an equipped item, while an automated sheet loads its rules', () => {
    expect(waitsForRules({ equipped: false }, loading, 'equip')).toBe(true);
    expect(waitsForRules({ equipped: true }, loading, 'other')).toBe(true);
    expect(waitsForRules({ equipped: false }, loading, 'other')).toBe(false);
  });

  it('holds nothing once the rules are there, or on a manual character', () => {
    expect(waitsForRules({ equipped: true }, { automated: true, library: testLibrary() }, 'equip')).toBe(false);
    expect(waitsForRules({ equipped: true }, { automated: false, library: undefined }, 'equip')).toBe(false);
  });
});

describe('armorWarningText', () => {
  it('says what is wrong with the armour worn', () => {
    const t = i18n.t;
    expect(armorWarningText({ kind: 'notProficient', category: 'medium' }, t)).toBe('Not proficient with medium armour.');
    expect(armorWarningText({ kind: 'notProficient', category: 'shield' }, t)).toBe('Not proficient with shields.');
    expect(armorWarningText({ kind: 'strength', name: 'Plate', strength: 15 }, t)).toBe('Plate needs Strength 15.');
    expect(armorWarningText({ kind: 'severalArmors' }, t)).toBe('More than one armour is equipped. The best one counts.');
    expect(armorWarningText({ kind: 'severalShields' }, t)).toBe('More than one shield is equipped. Only one counts.');
  });
});

describe('made for a state', () => {
  const wings = 'srd-5.1:feature:dragon-wings#wings';

  it('offers the states whose armour need body armour made for them lifts, by name', () => {
    const states = [
      { id: wings, name: 'Dragon Wings', unlessMadeFor: true },
      { id: 'test-options:feature:spellblade-steel-dance#dance', name: 'Steel Dance', unlessMadeFor: false },
    ];
    expect(madeForOffers(states)).toEqual([{ key: wings, name: 'Dragon Wings' }]);
    expect(madeForOffers([])).toEqual([]);
  });

  it('shows the offers on body armour only, not on a shield or without armour', () => {
    expect(offersMadeFor({ on: true, category: 'light' })).toBe(true);
    expect(offersMadeFor({ on: true, category: 'heavy' })).toBe(true);
    expect(offersMadeFor({ on: true, category: 'shield' })).toBe(false);
    expect(offersMadeFor({ on: false, category: 'medium' })).toBe(false);
  });

  it('ticks and unticks one key and keeps the others', () => {
    expect(toggledMadeFor(['other#veil'], wings, true)).toEqual(['other#veil', wings]);
    expect(toggledMadeFor(['other#veil', wings], wings, true)).toEqual(['other#veil', wings]);
    expect(toggledMadeFor(['other#veil', wings], wings, false)).toEqual(['other#veil']);
  });
});
