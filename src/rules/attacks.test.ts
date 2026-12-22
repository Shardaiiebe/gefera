import { describe, expect, it } from 'vitest';
import type { WeaponData } from '@/domain/effects';
import {
  attacks,
  MARTIAL_ARTS_NOTE,
  naturalDice,
  spellAttackBonus,
  spellSaveDc,
  type Attack,
  type AttackInput,
  type EquippedWeapon,
} from './attacks';

const weaponData = (overrides: Partial<WeaponData>): WeaponData => ({
  class: 'simple',
  range: 'melee',
  damage: { dice: '1d6', type: 'bludgeoning' },
  versatile: null,
  properties: [],
  reach: null,
  bonus: 0,
  base: null,
  ...overrides,
});

const mace: EquippedWeapon = { name: 'Mace', slug: 'mace', weapon: weaponData({}) };
const javelin: EquippedWeapon = {
  name: 'Javelin',
  slug: 'javelin',
  weapon: weaponData({ damage: { dice: '1d6', type: 'piercing' }, properties: ['thrown'], reach: { normal: 30, long: 120 } }),
};
const rapier: EquippedWeapon = {
  name: 'Rapier',
  slug: 'rapier',
  weapon: weaponData({ class: 'martial', damage: { dice: '1d8', type: 'piercing' }, properties: ['finesse'] }),
};
const longbow: EquippedWeapon = {
  name: 'Longbow',
  slug: 'longbow',
  weapon: weaponData({
    class: 'martial',
    range: 'ranged',
    damage: { dice: '1d8', type: 'piercing' },
    properties: ['ammunition', 'heavy', 'two-handed'],
    reach: { normal: 150, long: 600 },
  }),
};
const handaxe: EquippedWeapon = {
  name: 'Handaxe',
  slug: 'handaxe',
  weapon: weaponData({
    damage: { dice: '1d6', type: 'slashing' },
    properties: ['light', 'thrown'],
    reach: { normal: 20, long: 60 },
  }),
};
const longsword: EquippedWeapon = {
  name: 'Longsword',
  slug: 'longsword',
  weapon: weaponData({
    class: 'martial',
    damage: { dice: '1d8', type: 'slashing' },
    versatile: '1d10',
    properties: ['versatile'],
  }),
};
const net: EquippedWeapon = {
  name: 'Net',
  slug: 'net',
  weapon: weaponData({
    class: 'martial',
    range: 'ranged',
    damage: null,
    properties: ['special', 'thrown'],
    reach: { normal: 5, long: 15 },
  }),
};

const input = (overrides: Partial<AttackInput> = {}): AttackInput => ({
  weapons: [],
  abilityModifiers: { str: 2, dex: 3, con: 1, int: 0, wis: 1, cha: 0 },
  proficiencyBonus: 2,
  weaponProficiencies: ['simple'],
  bonuses: [],
  notes: [],
  ...overrides,
});

function lineFor(result: Attack[], name: string, mode: Attack['mode'] = 'melee'): Attack {
  const line = result.find(
    (attack) => attack.source.kind === 'weapon' && attack.source.name === name && attack.mode === mode,
  );
  if (line === undefined) {
    throw new Error(`No ${mode} line for ${name}.`);
  }
  return line;
}

function unarmed(result: Attack[]): Attack {
  const line = result.find((attack) => attack.source.kind === 'unarmed');
  if (line === undefined) {
    throw new Error('No unarmed strike.');
  }
  return line;
}

describe('attacks', () => {
  it('uses Str for a melee weapon and adds proficiency', () => {
    expect(lineFor(attacks(input({ weapons: [{ ...mace, itemId: 'item-mace' }] })), 'Mace')).toEqual({
      source: { kind: 'weapon', name: 'Mace' },
      itemId: 'item-mace',
      mode: 'melee',
      scopes: ['melee', 'strengthMelee', 'oneHandedMelee'],
      ability: 'str',
      proficient: true,
      toHit: 4,
      damage: { dice: '1d6', versatile: null, modifier: 2, type: 'bludgeoning' },
      range: null,
      reach: null,
      magical: false,
    });
  });

  it('uses Dex for a ranged weapon and shows its range', () => {
    const line = lineFor(attacks(input({ weapons: [longbow], weaponProficiencies: ['martial'] })), 'Longbow', 'ranged');
    expect(line).toMatchObject({ ability: 'dex', toHit: 5, range: { normal: 150, long: 600 } });
    expect(line.damage?.modifier).toBe(3);
  });

  it('uses the better of Str and Dex for a finesse weapon', () => {
    expect(lineFor(attacks(input({ weapons: [rapier] })), 'Rapier').ability).toBe('dex');
    const strong = input({ weapons: [rapier], abilityModifiers: { ...input().abilityModifiers, str: 4 } });
    expect(lineFor(attacks(strong), 'Rapier').ability).toBe('str');
  });

  it('gives a Strength melee bonus to melee weapons and the unarmed strike used with Strength, not to a finesse weapon used with Dex, a bow or a throw', () => {
    const rage: AttackInput['bonuses'] = [{ to: 'damage', value: 2, weapon: 'strengthMelee' }];
    const lines = attacks(input({ weapons: [mace, rapier, longbow, javelin], bonuses: rage }));
    expect(lineFor(lines, 'Mace').damage?.modifier).toBe(4);
    expect(lineFor(lines, 'Rapier').damage?.modifier).toBe(3);
    expect(lineFor(lines, 'Longbow', 'ranged').damage?.modifier).toBe(3);
    expect(lineFor(lines, 'Javelin').damage?.modifier).toBe(4);
    expect(lineFor(lines, 'Javelin', 'thrown').damage?.modifier).toBe(2);
    expect(unarmed(lines).damage?.modifier).toBe(5);
    const strong = attacks(input({ weapons: [rapier], abilityModifiers: { ...input().abilityModifiers, str: 4 }, bonuses: rage }));
    expect(lineFor(strong, 'Rapier').damage?.modifier).toBe(6);
  });

  it('leaves proficiency out when the weapon is not in the lists', () => {
    const line = lineFor(attacks(input({ weapons: [rapier] })), 'Rapier');
    expect(line).toMatchObject({ proficient: false, toHit: 3 });
  });

  it('makes a wizard proficient with a Dagger of Venom through its base weapon', () => {
    const venom: EquippedWeapon = {
      name: 'Dagger of Venom',
      slug: 'dagger-of-venom',
      weapon: weaponData({
        damage: { dice: '1d4', type: 'piercing' },
        properties: ['finesse', 'light', 'thrown'],
        reach: { normal: 20, long: 60 },
        bonus: 1,
        base: 'dagger',
      }),
    };
    const wizard = ['Daggers', 'darts', 'slings', 'quarterstaffs', 'light crossbows'];
    const line = lineFor(attacks(input({ weapons: [venom], weaponProficiencies: wizard })), 'Dagger of Venom');
    expect(line).toMatchObject({ proficient: true, toHit: 3 + 2 + 1 });
  });

  it('adds a thrown line with the range for a thrown melee weapon', () => {
    const result = attacks(input({ weapons: [handaxe] }));
    expect(lineFor(result, 'Handaxe').range).toBeNull();
    expect(lineFor(result, 'Handaxe', 'thrown')).toMatchObject({
      ability: 'str',
      toHit: 4,
      range: { normal: 20, long: 60 },
    });
  });

  it('keeps the versatile die', () => {
    const line = lineFor(attacks(input({ weapons: [longsword], weaponProficiencies: ['martial'] })), 'Longsword');
    expect(line.damage).toEqual({ dice: '1d8', versatile: { dice: '1d10', modifier: 2 }, modifier: 2, type: 'slashing' });
  });

  // SRD 5.1 p. 24, Fighting Style, Dueling: "When you are wielding a melee weapon in one hand and no other weapons,
  // you gain a +2 bonus to damage rolls with that weapon."
  it('adds a one-handed melee bonus to a weapon held in one hand only, not to the versatile or a two-handed die', () => {
    const greataxe: EquippedWeapon = {
      name: 'Greataxe',
      slug: 'greataxe',
      weapon: weaponData({ class: 'martial', damage: { dice: '1d12', type: 'slashing' }, properties: ['heavy', 'two-handed'] }),
    };
    const bonuses = [
      { to: 'damage', value: 2, weapon: 'oneHandedMelee' },
      { to: 'damage', value: 1, weapon: 'melee' },
    ] as const;
    const result = attacks(input({ weapons: [longsword, greataxe, handaxe, longbow], weaponProficiencies: ['simple', 'martial'], bonuses }));
    expect(lineFor(result, 'Longsword').damage).toMatchObject({ modifier: 5, versatile: { dice: '1d10', modifier: 3 } });
    expect(lineFor(result, 'Greataxe').damage?.modifier).toBe(3);
    expect(lineFor(result, 'Handaxe').damage?.modifier).toBe(5);
    expect(lineFor(result, 'Handaxe', 'thrown').damage?.modifier).toBe(4);
    expect(lineFor(result, 'Longbow', 'ranged').damage?.modifier).toBe(3);
    expect(unarmed(result).damage?.modifier).toBe(4);
  });

  it('has no damage for a weapon without it', () => {
    expect(lineFor(attacks(input({ weapons: [net] })), 'Net', 'ranged').damage).toBeNull();
  });

  it('adds a magic weapon’s bonus to hit and damage', () => {
    const magic: EquippedWeapon = { ...mace, name: 'Mace, +1', weapon: { ...mace.weapon, bonus: 1 } };
    const line = lineFor(attacks(input({ weapons: [magic] })), 'Mace, +1');
    expect(line.toHit).toBe(5);
    expect(line.damage?.modifier).toBe(3);
  });

  it('adds an item’s own attack and damage bonuses each to its own number', () => {
    const blessed: EquippedWeapon = { ...mace, name: 'Blessed mace', itemBonus: { attack: 1, damage: 2 } };
    const line = lineFor(attacks(input({ weapons: [blessed] })), 'Blessed mace');
    expect(line.toHit).toBe(5);
    expect(line.damage?.modifier).toBe(4);
  });

  it('adds bonuses that match the weapon’s reach or every weapon', () => {
    const bonuses = [
      { to: 'attack', value: 2, weapon: 'ranged' },
      { to: 'damage', value: 2, weapon: 'melee' },
      { to: 'attack', value: 1, weapon: null },
    ] as const;
    const result = attacks(input({ weapons: [mace, longbow], weaponProficiencies: ['simple', 'martial'], bonuses }));
    expect(lineFor(result, 'Mace')).toMatchObject({ toHit: 5, damage: { modifier: 4 } });
    expect(lineFor(result, 'Longbow', 'ranged')).toMatchObject({ toHit: 8, damage: { modifier: 3 } });
  });

  it('gives each line the scopes its bonuses matched and its item', () => {
    const result = attacks(input({ weapons: [{ ...handaxe, itemId: 'axe' }, longbow] }));
    expect(lineFor(result, 'Handaxe')).toMatchObject({ itemId: 'axe', scopes: ['melee', 'strengthMelee', 'oneHandedMelee'] });
    expect(lineFor(result, 'Handaxe', 'thrown')).toMatchObject({ itemId: 'axe', scopes: ['oneHandedMelee'] });
    expect(lineFor(result, 'Longbow', 'ranged')).toMatchObject({ itemId: null, scopes: ['ranged'] });
  });

  it('always ends with an unarmed strike of 1 + Str', () => {
    const result = attacks(input({ weapons: [mace] }));
    expect(result.at(-1)).toEqual({
      source: { kind: 'unarmed' },
      itemId: null,
      mode: 'melee',
      scopes: ['melee', 'strengthMelee'],
      ability: 'str',
      proficient: true,
      toHit: 4,
      damage: { dice: null, versatile: null, modifier: 3, type: 'bludgeoning' },
      range: null,
      reach: null,
      magical: false,
    });
  });

  // SRD 5.1 p. 95: an unarmed strike is a melee weapon attack, held in no hand.
  it('gives the unarmed strike melee bonuses, but no one-handed or ranged ones', () => {
    const bonuses = [
      { to: 'attack', value: 1, weapon: null },
      { to: 'damage', value: 2, weapon: null },
      { to: 'attack', value: 4, weapon: 'melee' },
      { to: 'damage', value: 2, weapon: 'melee' },
      { to: 'damage', value: 3, weapon: 'oneHandedMelee' },
      { to: 'damage', value: 5, weapon: 'ranged' },
    ] as const;
    expect(unarmed(attacks(input({ bonuses })))).toMatchObject({ toHit: 9, damage: { modifier: 7 } });
  });

  it('gives a Dexterity unarmed strike no Strength melee bonus', () => {
    const notes = [{ label: MARTIAL_ARTS_NOTE, value: '1d4' }];
    const bonuses = [{ to: 'damage', value: 2, weapon: 'strengthMelee' }] as const;
    expect(unarmed(attacks(input({ notes, bonuses }))).damage?.modifier).toBe(3);
  });

  it('uses the Martial Arts die and the better ability for the unarmed strike', () => {
    const notes = [
      { label: 'Ki points', value: '4' },
      { label: MARTIAL_ARTS_NOTE, value: '1d4' },
    ];
    expect(unarmed(attacks(input({ notes })))).toMatchObject({
      ability: 'dex',
      toHit: 5,
      damage: { dice: '1d4', modifier: 3 },
    });
  });
});

describe('natural weapons', () => {
  const natural = (name: string, overrides: Partial<NonNullable<EquippedWeapon['natural']>> = {}): EquippedWeapon => ({
    name,
    slug: null,
    weapon: weaponData({ damage: { dice: '1d10', type: 'piercing' } }),
    natural: { from: 'Feral Shift', abilities: ['str'], proficient: true, reach: null, magical: false, unarmed: false, ...overrides },
  });
  const naturalLine = (result: Attack[], name: string) => result.find((attack) => attack.source.kind === 'natural' && attack.source.name === name);

  it('is a melee line from its feature that takes the Strength melee bonuses but no one-handed one', () => {
    const bonuses = [
      { to: 'damage', value: 2, weapon: 'strengthMelee' },
      { to: 'attack', value: 1, weapon: 'melee' },
      { to: 'damage', value: 2, weapon: 'oneHandedMelee' },
      { to: 'damage', value: 5, weapon: 'ranged' },
    ] as const;
    expect(naturalLine(attacks(input({ weapons: [natural('Bite', { reach: 10, magical: true })], bonuses })), 'Bite')).toEqual({
      source: { kind: 'natural', name: 'Bite', from: 'Feral Shift', unarmed: false },
      itemId: null,
      mode: 'melee',
      scopes: ['melee', 'strengthMelee'],
      ability: 'str',
      proficient: true,
      toHit: 5,
      damage: { dice: '1d10', versatile: null, modifier: 4, type: 'piercing' },
      range: null,
      reach: 10,
      magical: true,
    });
  });

  it('uses the best of its abilities, and adds no proficiency when it has none', () => {
    const arms = natural('Spirit hands', { abilities: ['dex', 'int', 'wis'], proficient: false });
    expect(naturalLine(attacks(input({ weapons: [arms], abilityModifiers: { str: 2, dex: 3, con: 1, int: 0, wis: 4, cha: 0 } })), 'Spirit hands')).toMatchObject({
      ability: 'wis',
      proficient: false,
      toHit: 4,
      damage: { modifier: 4 },
    });
  });

  it('reads the Martial Arts die for dice that name it, and deals a flat 1 without one', () => {
    expect(naturalDice('1d8', [])).toBe('1d8');
    expect(naturalDice('martialArts', [{ label: MARTIAL_ARTS_NOTE, value: '1d6' }])).toBe('1d6');
    expect(naturalDice('martialArts', [])).toBe('1');
  });
});

describe('spellAttackBonus and spellSaveDc', () => {
  it('adds the proficiency bonus and the ability modifier', () => {
    expect(spellAttackBonus(3, 2)).toBe(5);
    expect(spellSaveDc(3, 2)).toBe(13);
    expect(spellAttackBonus(-1, 2)).toBe(1);
    expect(spellSaveDc(-1, 2)).toBe(9);
  });
});
