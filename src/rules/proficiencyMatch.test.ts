import { describe, expect, it } from 'vitest';
import {
  isProficientWithArmor,
  isProficientWithWeapon,
  proficiencyWords,
  type WeaponIdentity,
} from './proficiencyMatch';

const rapier: WeaponIdentity = { name: 'Rapier', slug: 'rapier', base: null, class: 'martial' };
const handCrossbow: WeaponIdentity = { name: 'Crossbow, hand', slug: 'crossbow-hand', base: null, class: 'martial' };
const dagger: WeaponIdentity = { name: 'Dagger', slug: 'dagger', base: null, class: 'simple' };

describe('proficiencyWords', () => {
  it('ignores case, word order, punctuation and plurals', () => {
    expect(proficiencyWords('Hand crossbows')).toBe(proficiencyWords('Crossbow, hand'));
    expect(proficiencyWords('crossbow-hand')).toBe('crossbow hand');
    expect(proficiencyWords('Thieves’ tools')).toBe(proficiencyWords("thieves' tools"));
  });

  it('drops a key prefix and numbers', () => {
    expect(proficiencyWords('weapon:longsword')).toBe('longsword');
    expect(proficiencyWords('armor:medium')).toBe('medium');
    expect(proficiencyWords('Longsword, +1')).toBe('longsword');
  });

  it('reads armour as armor and keeps a double s', () => {
    expect(proficiencyWords('Light armour')).toBe(proficiencyWords('light armor'));
    expect(proficiencyWords('Glass')).toBe('glass');
  });
});

describe('isProficientWithWeapon', () => {
  it('matches the weapon class as a grant or as written', () => {
    expect(isProficientWithWeapon(dagger, ['simple'])).toBe(true);
    expect(isProficientWithWeapon(dagger, ['Simple weapons'])).toBe(true);
    expect(isProficientWithWeapon(dagger, ['weapon:simple'])).toBe(true);
    expect(isProficientWithWeapon(rapier, ['Martial weapons'])).toBe(true);
    expect(isProficientWithWeapon(rapier, ['simple'])).toBe(false);
  });

  it('matches the weapon by name or slug', () => {
    expect(isProficientWithWeapon(rapier, ['Rapier'])).toBe(true);
    expect(isProficientWithWeapon(rapier, ['rapiers'])).toBe(true);
    expect(isProficientWithWeapon(handCrossbow, ['crossbow-hand'])).toBe(true);
    expect(isProficientWithWeapon(handCrossbow, ['Hand crossbows'])).toBe(true);
  });

  it('matches a weapon without a slug by its name', () => {
    expect(isProficientWithWeapon({ name: 'Rapier', slug: null, base: null, class: 'martial' }, ['rapier'])).toBe(true);
    expect(isProficientWithWeapon({ name: 'Rapier', slug: null, base: null, class: 'martial' }, ['longsword'])).toBe(false);
  });

  it('matches a named magic weapon by its base weapon', () => {
    const venom: WeaponIdentity = { name: 'Dagger of Venom', slug: 'dagger-of-venom', base: 'dagger', class: 'simple' };
    expect(isProficientWithWeapon(venom, ['Daggers', 'darts'])).toBe(true);
    expect(isProficientWithWeapon({ ...venom, base: null }, ['Daggers', 'darts'])).toBe(false);
    const sunBlade: WeaponIdentity = { name: 'Sun Blade', slug: 'sun-blade', base: 'longsword', class: 'martial' };
    expect(isProficientWithWeapon(sunBlade, ['Longswords'])).toBe(true);
  });

  it('is false without a matching entry', () => {
    expect(isProficientWithWeapon(rapier, [])).toBe(false);
    expect(isProficientWithWeapon(rapier, ['Shortsword', 'Longbow'])).toBe(false);
  });
});

describe('isProficientWithArmor', () => {
  it('matches the category as a grant or as written', () => {
    expect(isProficientWithArmor('light', ['light'])).toBe(true);
    expect(isProficientWithArmor('medium', ['Medium armour'])).toBe(true);
    expect(isProficientWithArmor('heavy', ['armor:heavy'])).toBe(true);
    expect(isProficientWithArmor('heavy', ['light', 'medium'])).toBe(false);
  });

  it('reads all armour as light, medium and heavy, not shields', () => {
    expect(isProficientWithArmor('heavy', ['All armor'])).toBe(true);
    expect(isProficientWithArmor('shield', ['All armor'])).toBe(false);
  });

  it('matches shields', () => {
    expect(isProficientWithArmor('shield', ['shield'])).toBe(true);
    expect(isProficientWithArmor('shield', ['Shields'])).toBe(true);
    expect(isProficientWithArmor('shield', ['light'])).toBe(false);
  });
});
