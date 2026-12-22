import { describe, expect, it } from 'vitest';
import type { ArmorData, WeaponData } from '@/domain/effects';
import { firstGearIssueField, gearFormFrom, parseGearForm, withoutGearIssue, type GearForm } from './gearForm';

const dagger: WeaponData = {
  class: 'simple',
  range: 'melee',
  damage: { dice: '1d4', type: 'piercing' },
  versatile: null,
  properties: ['finesse', 'light', 'thrown'],
  reach: { normal: 20, long: 60 },
  bonus: 1,
  base: 'dagger',
};

const chain: ArmorData = {
  category: 'medium',
  base: 13,
  dexBonus: true,
  maxDex: 2,
  strength: null,
  stealthDisadvantage: false,
  bonus: 0,
};

function withWeapon(patch: Partial<GearForm['weapon']>): GearForm {
  const form = gearFormFrom(null);
  return { ...form, weapon: { ...form.weapon, on: true, ...patch } };
}

describe('gearFormFrom and parseGearForm', () => {
  it('reads back the weapon and armour an item holds', () => {
    const gear = { weapon: dagger, armor: chain };
    expect(parseGearForm(gearFormFrom(gear))).toEqual({ ok: true, gear });
    expect(gearFormFrom({ weapon: dagger, armor: null }).weapon).toMatchObject({ dice: '1d4', normal: '20', long: '60', bonus: '1' });
  });

  it('gives an item with both groups off no gear, whatever the hidden fields say', () => {
    const form = gearFormFrom({ weapon: dagger, armor: chain });
    expect(parseGearForm({ weapon: { ...form.weapon, on: false, dice: 'x' }, armor: { ...form.armor, on: false } })).toEqual({ ok: true, gear: null });
  });

  it('makes a weapon without dice a weapon that deals no damage, and an empty bonus 0', () => {
    expect(parseGearForm(withWeapon({ class: 'martial', range: 'ranged', properties: ['special'] }))).toEqual({
      ok: true,
      gear: {
        weapon: { class: 'martial', range: 'ranged', damage: null, versatile: null, properties: ['special'], reach: null, bonus: 0, base: null },
        armor: null,
      },
    });
  });

  it('keeps the properties in the order they were ticked, each once', () => {
    const parsed = parseGearForm(withWeapon({ properties: ['thrown', 'light', 'thrown'] }));
    expect(parsed.ok && parsed.gear?.weapon?.properties).toEqual(['thrown', 'light']);
  });

  it('refuses dice it cannot read, damage dice without a type, one range alone and a bonus over 5', () => {
    const parsed = parseGearForm(withWeapon({ dice: '1d8', versatile: 'd10', normal: '20', bonus: '6' }));
    expect(parsed).toEqual({
      ok: false,
      issues: {
        damageType: { kind: 'damageType' },
        versatile: { kind: 'dice' },
        long: { kind: 'rangePair' },
        weaponBonus: { kind: 'range', min: 0, max: 5 },
      },
    });
    expect(parsed.ok ? undefined : firstGearIssueField(parsed.issues)).toBe('damageType');
    expect(parsed.ok ? {} : withoutGearIssue(parsed.issues, 'long')).not.toHaveProperty('long');
  });

  it('turns tabs in the damage type into spaces and drops other control characters', () => {
    const parsed = parseGearForm(withWeapon({ dice: '1d8', damageType: '\tcold\u0007\tiron ' }));
    expect(parsed.ok && parsed.gear?.weapon?.damage).toMatchObject({ type: 'cold iron' });
    expect(parseGearForm(withWeapon({ dice: '1d8', damageType: '\u0000\t' }))).toEqual({ ok: false, issues: { damageType: { kind: 'damageType' } } });
  });

  it('needs an armour class, drops the Dexterity cap without Dexterity and checks Strength', () => {
    const form = gearFormFrom(null);
    const armor = { ...form.armor, on: true, base: '', dexBonus: false, maxDex: 'x', strength: '31' };
    expect(parseGearForm({ ...form, armor })).toEqual({
      ok: false,
      issues: { armorBase: { kind: 'range', min: 0, max: 30 }, strength: { kind: 'range', min: 1, max: 30 } },
    });
    expect(parseGearForm({ ...form, armor: { ...armor, base: '18', strength: '15' } })).toEqual({
      ok: true,
      gear: {
        weapon: null,
        armor: { category: 'light', base: 18, dexBonus: false, maxDex: null, strength: 15, stealthDisadvantage: false, bonus: 0 },
      },
    });
  });

  it('reads a magic bonus written with a plus sign', () => {
    const weapon = parseGearForm(withWeapon({ bonus: '+1' }));
    expect(weapon.ok && weapon.gear?.weapon?.bonus).toBe(1);
    const form = gearFormFrom({ weapon: null, armor: chain });
    const armor = parseGearForm({ ...form, armor: { ...form.armor, bonus: ' +2 ' } });
    expect(armor.ok && armor.gear?.armor?.bonus).toBe(2);
  });

  // A shield adds 2 whatever is stored (SRD 5.1 Armor table), so its form asks for no armour class.
  it('stores a base of 2 for a shield without asking for one', () => {
    const form = gearFormFrom(null);
    const parsed = parseGearForm({ ...form, armor: { ...form.armor, on: true, category: 'shield', base: '' } });
    expect(parsed.ok && parsed.gear?.armor).toMatchObject({ category: 'shield', base: 2 });
  });
});
