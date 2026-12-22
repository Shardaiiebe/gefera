import { describe, expect, it } from 'vitest';
import type { ArmorData } from '@/domain/effects';
import { armorClass, tooHeavy, type AcFormula, type ArmorClassInput, type EquippedArmor } from './armorClass';

const armorData = (overrides: Partial<ArmorData>): ArmorData => ({
  category: 'light',
  base: 11,
  dexBonus: true,
  maxDex: null,
  strength: null,
  stealthDisadvantage: false,
  bonus: 0,
  ...overrides,
});

const leather: EquippedArmor = { name: 'Leather armor', armor: armorData({}) };
const scaleMail: EquippedArmor = {
  name: 'Scale mail',
  armor: armorData({ category: 'medium', base: 14, maxDex: 2, stealthDisadvantage: true }),
};
const plate: EquippedArmor = {
  name: 'Plate armor',
  armor: armorData({ category: 'heavy', base: 18, dexBonus: false, strength: 15, stealthDisadvantage: true }),
};
const shield: EquippedArmor = { name: 'Shield', armor: armorData({ category: 'shield', base: 2, dexBonus: false }) };

const barbarian: AcFormula = {
  source: 'Unarmored Defense',
  base: 10,
  add: ['dex', 'con'],
  shield: true,
  when: 'noArmor',
};
const monk: AcFormula = { ...barbarian, add: ['dex', 'wis'], shield: false, when: 'noArmorNoShield' };

const input = (overrides: Partial<ArmorClassInput> = {}): ArmorClassInput => ({
  abilityModifiers: { str: -1, dex: 3, con: 2, int: 0, wis: 3, cha: 1 },
  strength: 8,
  equipped: [],
  formulas: [],
  bonuses: [],
  armorProficiencies: ['light', 'medium', 'shield'],
  weapons: 0,
  override: null,
  ...overrides,
});

describe('armorClass', () => {
  it('is 10 + Dex with nothing worn', () => {
    expect(armorClass(input())).toEqual({
      value: 13,
      edited: false,
      parts: [
        { kind: 'unarmored', value: 10 },
        { kind: 'ability', ability: 'dex', value: 3 },
      ],
      warnings: [],
    });
  });

  it('adds the full Dex modifier to light armour', () => {
    const result = armorClass(input({ equipped: [leather] }));
    expect(result.value).toBe(14);
    expect(result.parts).toEqual([
      { kind: 'armor', name: 'Leather armor', value: 11 },
      { kind: 'ability', ability: 'dex', value: 3 },
    ]);
  });

  it('caps Dex for medium armour and adds none for heavy armour', () => {
    expect(armorClass(input({ equipped: [scaleMail] })).value).toBe(16);
    expect(armorClass(input({ equipped: [plate], strength: 15, armorProficiencies: ['heavy'] }))).toMatchObject({
      value: 18,
      parts: [{ kind: 'armor', name: 'Plate armor', value: 18 }],
      warnings: [],
    });
  });

  it('subtracts a negative Dex modifier below a medium cap', () => {
    const clumsy = input({ equipped: [scaleMail], abilityModifiers: { ...input().abilityModifiers, dex: -1 } });
    expect(armorClass(clumsy).value).toBe(13);
  });

  it('drops 10 + Dex while body armour is worn', () => {
    const nimble = { ...input().abilityModifiers, dex: 5 };
    const hide: EquippedArmor = { name: 'Hide armor', armor: armorData({ category: 'medium', base: 12, maxDex: 2 }) };
    const ringMail: EquippedArmor = {
      name: 'Ring mail',
      armor: armorData({ category: 'heavy', base: 14, dexBonus: false, stealthDisadvantage: true }),
    };
    expect(armorClass(input({ equipped: [hide], abilityModifiers: nimble })).value).toBe(14);
    expect(armorClass(input({ equipped: [ringMail], abilityModifiers: nimble, armorProficiencies: ['heavy'] }))).toMatchObject({
      value: 14,
      parts: [{ kind: 'armor', name: 'Ring mail', value: 14 }],
    });
  });

  it('adds the bonus of magic armour with it', () => {
    const plusOne: EquippedArmor = { name: 'Leather armor, +1', armor: armorData({ bonus: 1 }) };
    expect(armorClass(input({ equipped: [plusOne] })).parts).toContainEqual({
      kind: 'magic',
      name: 'Leather armor, +1',
      value: 1,
    });
    expect(armorClass(input({ equipped: [plusOne] })).value).toBe(15);
  });

  it('adds one shield', () => {
    const result = armorClass(input({ equipped: [leather, shield] }));
    expect(result.value).toBe(16);
    expect(result.parts).toContainEqual({ kind: 'shield', name: 'Shield', value: 2 });
  });

  it('counts only the best of several shields and warns', () => {
    const magicShield: EquippedArmor = { name: 'Shield, +1', armor: { ...shield.armor, bonus: 1 } };
    const result = armorClass(input({ equipped: [shield, magicShield] }));
    expect(result.value).toBe(13 + 3);
    expect(result.warnings).toEqual([{ kind: 'severalShields' }]);
  });

  it('takes the best of several armours and warns', () => {
    const result = armorClass(input({ equipped: [leather, scaleMail] }));
    expect(result.value).toBe(16);
    expect(result.warnings).toEqual([{ kind: 'severalArmors' }]);
  });

  it('uses an AC formula when it beats 10 + Dex', () => {
    const result = armorClass(input({ formulas: [barbarian] }));
    expect(result.value).toBe(15);
    expect(result.parts).toEqual([
      { kind: 'formula', source: 'Unarmored Defense', value: 10 },
      { kind: 'ability', ability: 'dex', value: 3 },
      { kind: 'ability', ability: 'con', value: 2 },
    ]);
  });

  it('prefers a formula that ties with 10 + Dex and keeps 10 + Dex over a worse one', () => {
    const weak: AcFormula = { ...barbarian, add: ['dex', 'int'] };
    expect(armorClass(input({ formulas: [weak] })).parts[0]).toEqual({
      kind: 'formula',
      source: 'Unarmored Defense',
      value: 10,
    });
    const worse: AcFormula = { ...barbarian, add: ['str'] };
    expect(armorClass(input({ formulas: [worse] })).parts[0]).toEqual({ kind: 'unarmored', value: 10 });
  });

  it('drops a no-armour formula while armour is worn', () => {
    expect(armorClass(input({ formulas: [barbarian], equipped: [leather] })).value).toBe(14);
  });

  it('keeps a formula that allows a shield and adds the shield', () => {
    expect(armorClass(input({ formulas: [barbarian], equipped: [shield] })).value).toBe(17);
  });

  it('drops a formula without shield while a shield is worn', () => {
    expect(armorClass(input({ formulas: [monk] })).value).toBe(16);
    expect(armorClass(input({ formulas: [monk], equipped: [shield] })).value).toBe(15);
    const shieldAllowedButNoShieldWhen: AcFormula = { ...monk, shield: true };
    expect(armorClass(input({ formulas: [shieldAllowedButNoShieldWhen], equipped: [shield] })).value).toBe(15);
    const noArmorWithoutShield: AcFormula = { ...monk, when: 'noArmor' };
    expect(armorClass(input({ formulas: [noArmorWithoutShield], equipped: [shield] })).value).toBe(15);
  });

  it('adds the bonuses whose condition holds', () => {
    const bonuses = [
      { source: 'Ring of Protection', value: 1, when: 'always' },
      { source: 'Defense', value: 1, when: 'armor' },
      { source: 'Bracers of Defense', value: 2, when: 'noArmorNoShield' },
    ] as const;
    expect(armorClass(input({ bonuses, equipped: [leather] })).value).toBe(16);
    expect(armorClass(input({ bonuses })).value).toBe(16);
    expect(armorClass(input({ bonuses })).parts).toContainEqual({
      kind: 'bonus',
      source: 'Bracers of Defense',
      value: 2,
    });
  });

  it('lets an override win and marks it edited', () => {
    expect(armorClass(input({ equipped: [leather], override: 17 }))).toMatchObject({ value: 17, edited: true });
  });

  it('keeps the calculated value within the stored field’s limits', () => {
    expect(armorClass(input({ bonuses: [{ source: 'Test', value: 200, when: 'always' }] })).value).toBe(99);
  });

  it('warns once per armour category without proficiency', () => {
    const result = armorClass(input({ equipped: [plate, shield], strength: 15, armorProficiencies: ['light'] }));
    expect(result.warnings).toEqual([
      { kind: 'notProficient', category: 'heavy' },
      { kind: 'notProficient', category: 'shield' },
    ]);
  });

  it('warns when Strength is below the armour’s requirement', () => {
    const result = armorClass(input({ equipped: [plate], strength: 13, armorProficiencies: ['All armor'] }));
    expect(result.warnings).toEqual([{ kind: 'strength', name: 'Plate armor', strength: 15 }]);
  });
});

describe('tooHeavy', () => {
  it('holds for body armour whose Strength entry the wearer does not meet (SRD 5.1 p. 63)', () => {
    expect(tooHeavy(plate.armor, 14)).toBe(true);
    expect(tooHeavy(plate.armor, 15)).toBe(false);
    expect(tooHeavy(scaleMail.armor, 3)).toBe(false);
    expect(tooHeavy({ ...shield.armor, strength: 15 }, 8)).toBe(false);
  });
});
