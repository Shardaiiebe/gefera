import { describe, expect, it } from 'vitest';
import { whenHolds, type WhenState } from './when';

const bare: WhenState = { armor: false, mediumArmor: false, heavyArmor: false, shield: false, weapons: 0, proficient: null, conscious: true };
const lightArmor: WhenState = { ...bare, armor: true };
const plate: WhenState = { ...bare, armor: true, heavyArmor: true };
const shieldOnly: WhenState = { ...bare, shield: true };

describe('whenHolds', () => {
  it('always holds for always', () => {
    expect(whenHolds('always', bare)).toBe(true);
    expect(whenHolds('always', plate)).toBe(true);
  });

  it('noArmor holds without body armour, shield or not', () => {
    expect(whenHolds('noArmor', bare)).toBe(true);
    expect(whenHolds('noArmor', shieldOnly)).toBe(true);
    expect(whenHolds('noArmor', lightArmor)).toBe(false);
  });

  it('noArmorNoShield needs neither', () => {
    expect(whenHolds('noArmorNoShield', bare)).toBe(true);
    expect(whenHolds('noArmorNoShield', shieldOnly)).toBe(false);
    expect(whenHolds('noArmorNoShield', lightArmor)).toBe(false);
  });

  it('noHeavyArmor holds in light armour but not in heavy', () => {
    expect(whenHolds('noHeavyArmor', lightArmor)).toBe(true);
    expect(whenHolds('noHeavyArmor', plate)).toBe(false);
  });

  it('lightOrNoArmorNoShield refuses medium armour, heavy armour and a shield', () => {
    expect(whenHolds('lightOrNoArmorNoShield', bare)).toBe(true);
    expect(whenHolds('lightOrNoArmorNoShield', lightArmor)).toBe(true);
    expect(whenHolds('lightOrNoArmorNoShield', { ...bare, armor: true, mediumArmor: true })).toBe(false);
    expect(whenHolds('lightOrNoArmorNoShield', plate)).toBe(false);
    expect(whenHolds('lightOrNoArmorNoShield', shieldOnly)).toBe(false);
  });

  it('armor and shield hold while worn', () => {
    expect(whenHolds('armor', lightArmor)).toBe(true);
    expect(whenHolds('armor', shieldOnly)).toBe(false);
    expect(whenHolds('shield', shieldOnly)).toBe(true);
    expect(whenHolds('shield', lightArmor)).toBe(false);
  });

  it('oneWeapon holds with exactly one weapon equipped', () => {
    expect(whenHolds('oneWeapon', { ...bare, weapons: 1 })).toBe(true);
    expect(whenHolds('oneWeapon', bare)).toBe(false);
    expect(whenHolds('oneWeapon', { ...bare, weapons: 2 })).toBe(false);
  });

  it('notProficient holds only when proficiency is known to be missing', () => {
    expect(whenHolds('notProficient', { ...bare, proficient: false })).toBe(true);
    expect(whenHolds('notProficient', { ...bare, proficient: true })).toBe(false);
    expect(whenHolds('notProficient', bare)).toBe(false);
  });

  it('conscious fails only for a roll made unconscious', () => {
    expect(whenHolds('conscious', bare)).toBe(true);
    expect(whenHolds('conscious', { ...bare, conscious: false })).toBe(false);
  });
});
