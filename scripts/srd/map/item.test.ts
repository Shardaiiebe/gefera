import { describe, expect, it } from 'vitest';
import type { RawEquipment } from '../source';
import { armorData, mapEquipment, weaponData } from './item';

const ref = (index: string, name = index) => ({ index, name });

function gear(fields: Partial<RawEquipment> & Pick<RawEquipment, 'index' | 'name'>): RawEquipment {
  return {
    equipment_category: ref('adventuring-gear'),
    gear_category: ref('standard-gear'),
    cost: { quantity: 1, unit: 'gp' },
    ...fields,
  };
}

describe('mapEquipment', () => {
  it('maps a weapon with its category, damage and properties', () => {
    const mapped = mapEquipment({
      index: 'dagger',
      name: 'Dagger',
      equipment_category: ref('weapon'),
      category_range: 'Simple Melee',
      cost: { quantity: 2, unit: 'gp' },
      weight: 1,
      damage: { damage_dice: '1d4', damage_type: ref('piercing', 'Piercing') },
      throw_range: { normal: 20, long: 60 },
      properties: [ref('finesse', 'Finesse'), ref('light', 'Light'), ref('thrown', 'Thrown')],
    });
    expect(mapped).toMatchObject({
      type: 'item',
      entry: {
        id: 'srd-5.1:item:dagger',
        category: 'weapon',
        facts: [
          { label: 'Category', value: 'Simple melee weapon' },
          { label: 'Damage', value: '1d4 piercing' },
          { label: 'Properties', value: 'Finesse, light, thrown (range 20/60)' },
        ],
        weightHundredths: 100,
        value: { amount: 2, coin: 'gp' },
        bundle: 1,
      },
    });
  });

  it('writes ammunition and versatile properties with their numbers', () => {
    const mapped = mapEquipment({
      index: 'longbow',
      name: 'Longbow',
      equipment_category: ref('weapon'),
      category_range: 'Martial Ranged',
      cost: { quantity: 50, unit: 'gp' },
      range: { normal: 150, long: 600 },
      two_handed_damage: { damage_dice: '1d10', damage_type: ref('slashing', 'Slashing') },
      properties: [ref('ammunition', 'Ammunition'), ref('versatile', 'Versatile')],
    });
    expect(mapped.entry.facts.at(-1)).toEqual({
      label: 'Properties',
      value: 'Ammunition (range 150/600), versatile (1d10)',
    });
  });

  it('leaves out the monk property, which the SRD weapons table does not have', () => {
    const mapped = mapEquipment({
      index: 'quarterstaff',
      name: 'Quarterstaff',
      equipment_category: ref('weapon'),
      category_range: 'Simple Melee',
      cost: { quantity: 2, unit: 'sp' },
      two_handed_damage: { damage_dice: '1d8', damage_type: ref('bludgeoning', 'Bludgeoning') },
      properties: [ref('monk', 'Monk'), ref('versatile', 'Versatile')],
    });
    expect(mapped.entry.facts.at(-1)).toEqual({ label: 'Properties', value: 'Versatile (1d8)' });
  });

  it('gives gear without a price, which the SRD does not list, no value and no weight', () => {
    const mapped = mapEquipment(
      gear({ index: 'alms-box', name: 'Alms box', cost: { quantity: 0, unit: 'cp' }, weight: 0 }),
    );
    expect(mapped.entry).toMatchObject({ value: null, weightHundredths: null });
  });

  it('maps armour class with and without a Dexterity cap, and a shield', () => {
    const armor = (index: string, armorCategory: string, armorClass: NonNullable<RawEquipment['armor_class']>) =>
      mapEquipment({
        index,
        name: index,
        equipment_category: ref('armor'),
        armor_category: armorCategory,
        armor_class: armorClass,
        cost: { quantity: 10, unit: 'gp' },
        str_minimum: 0,
        stealth_disadvantage: false,
      }).entry.facts;
    expect(armor('hide', 'Medium', { base: 12, dex_bonus: true, max_bonus: 2 })).toEqual([
      { label: 'Category', value: 'Medium armor' },
      { label: 'Armor Class', value: '12 + Dex modifier (max 2)' },
    ]);
    expect(armor('shield', 'Shield', { base: 2, dex_bonus: false })).toEqual([
      { label: 'Category', value: 'Shield' },
      { label: 'Armor Class', value: '+2' },
    ]);
  });

  it('keeps a bundle with the weight and price of the whole bundle', () => {
    const mapped = mapEquipment(
      gear({
        index: 'sling-bullet',
        name: 'Sling bullet',
        gear_category: ref('ammunition'),
        quantity: 20,
        weight: 1.5,
        cost: { quantity: 4, unit: 'cp' },
      }),
    );
    expect(mapped.entry).toMatchObject({
      category: 'ammunition',
      bundle: 20,
      weightHundredths: 150,
      value: { amount: 4, coin: 'cp' },
    });
  });

  it('lists the contents of an equipment pack', () => {
    const mapped = mapEquipment(
      gear({
        index: 'explorers-pack',
        name: "Explorer's Pack",
        gear_category: ref('equipment-packs'),
        contents: [{ item: ref('torch'), quantity: 10 }],
      }),
    );
    expect(mapped.entry).toMatchObject({
      category: 'pack',
      weightHundredths: null,
      contents: [{ item: 'torch', quantity: 10 }],
    });
  });

  it('turns tools and the SRD tool kits into tools with their ability', () => {
    expect(
      mapEquipment({
        index: 'thieves-tools',
        name: "Thieves' Tools",
        equipment_category: ref('tools'),
        tool_category: 'Other Tools',
        cost: { quantity: 25, unit: 'gp' },
        weight: 1,
      }),
    ).toMatchObject({
      type: 'tool',
      entry: { id: 'srd-5.1:tool:thieves-tools', category: 'other', ability: 'dex', weightHundredths: 100 },
    });
    expect(
      mapEquipment(gear({ index: 'herbalism-kit', name: 'Herbalism Kit', gear_category: ref('kits') })),
    ).toMatchObject({
      type: 'tool',
      entry: { category: 'other', ability: 'int' },
    });
    expect(
      mapEquipment(gear({ index: 'healers-kit', name: "Healer's Kit", gear_category: ref('kits') })),
    ).toMatchObject({
      type: 'item',
      entry: { category: 'kit' },
    });
  });

  it('writes tool names in sentence case', () => {
    const tool = (index: string, name: string) =>
      mapEquipment({
        index,
        name,
        equipment_category: ref('tools'),
        tool_category: 'Other Tools',
        cost: { quantity: 1, unit: 'gp' },
      }).entry.name;
    expect(tool('smiths-tools', "Smith's Tools")).toBe("Smith's tools");
    expect(tool('playing-card-set', 'Playing Card Set')).toBe('Playing card set');
    expect(tool('cooks-utensils', "Cook's utensils")).toBe("Cook's utensils");
    expect(mapEquipment(gear({ index: 'disguise-kit', name: 'Disguise Kit' })).entry.name).toBe('Disguise kit');
  });

  it('tells mounts, drawn vehicles, ships and tack apart', () => {
    const vehicle = (index: string, vehicleCategory: string) =>
      mapEquipment({
        index,
        name: index,
        equipment_category: ref('mounts-and-vehicles'),
        vehicle_category: vehicleCategory,
        cost: { quantity: 1, unit: 'gp' },
      }).entry;
    expect(vehicle('warhorse', 'Mounts and Other Animals')).toMatchObject({ category: 'mount' });
    expect(vehicle('wagon', 'Tack, Harness, and Drawn Vehicles')).toMatchObject({ category: 'vehicle' });
    expect(vehicle('saddle-riding', 'Tack, Harness, and Drawn Vehicles')).toMatchObject({ category: 'tack' });
    expect(vehicle('rowboat', 'Waterborne Vehicles')).toMatchObject({ category: 'vehicle' });
  });
});

describe('weaponData and armorData', () => {
  const weapon = (fields: Partial<RawEquipment>) =>
    gear({
      index: 'w',
      name: 'W',
      equipment_category: ref('weapon'),
      weapon_category: 'Simple',
      weapon_range: 'Melee',
      damage: { damage_dice: '1d6', damage_type: ref('piercing', 'Piercing') },
      ...fields,
    });

  it('keeps the Weapons table numbers, the thrown or ammunition range as reach, and no monk property', () => {
    expect(
      weaponData(
        weapon({
          throw_range: { normal: 20, long: 60 },
          two_handed_damage: { damage_dice: '1d8', damage_type: ref('piercing', 'Piercing') },
          properties: [ref('thrown'), ref('versatile'), ref('monk')],
        }),
      ),
    ).toEqual({
      class: 'simple',
      range: 'melee',
      damage: { dice: '1d6', type: 'piercing' },
      versatile: '1d8',
      properties: ['thrown', 'versatile'],
      reach: { normal: 20, long: 60 },
      bonus: 0,
      base: null,
    });
    expect(
      weaponData(weapon({ weapon_category: 'Martial', weapon_range: 'Ranged', range: { normal: 150, long: 600 } })),
    ).toMatchObject({ class: 'martial', range: 'ranged', reach: { normal: 150, long: 600 } });
    expect(weaponData(weapon({ range: { normal: 5 } }))?.reach).toBeNull();
    expect(weaponData(gear({ index: 'rope', name: 'Rope' }))).toBeNull();
  });

  it('keeps the Armor table numbers', () => {
    const armor = (fields: Partial<RawEquipment>) =>
      armorData(gear({ index: 'a', name: 'A', equipment_category: ref('armor'), ...fields }));
    expect(
      armor({
        armor_category: 'Heavy',
        armor_class: { base: 16, dex_bonus: false },
        str_minimum: 13,
        stealth_disadvantage: true,
      }),
    ).toEqual({
      category: 'heavy',
      base: 16,
      dexBonus: false,
      maxDex: null,
      strength: 13,
      stealthDisadvantage: true,
      bonus: 0,
    });
    expect(
      armor({ armor_category: 'Medium', armor_class: { base: 14, dex_bonus: true, max_bonus: 2 }, str_minimum: 0 }),
    ).toMatchObject({ category: 'medium', maxDex: 2, strength: null, stealthDisadvantage: false });
    expect(armor({ armor_category: 'Shield', armor_class: { base: 2, dex_bonus: false } })?.category).toBe('shield');
    expect(armor({})).toBeNull();
  });
});
