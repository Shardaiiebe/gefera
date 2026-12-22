import type { ArmorClass, WeaponClass } from '@/domain/effects';

export interface WeaponIdentity {
  name: string;
  slug: string | null;
  base: string | null;
  class: WeaponClass;
}

function singular(word: string): string {
  return word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
}

// Matches a proficiency key ("weapon:crossbow-hand"), a slug or a written name ("Hand crossbows", "Crossbow, hand",
// "Longsword, +1") by their words, ignoring case, order, plurals, numbers and the armour spelling.
export function proficiencyWords(text: string): string {
  return text
    .toLowerCase()
    .replace(/^(armor|weapon):/, '')
    .replace(/['’]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((word) => word !== '' && !/^\d+$/.test(word))
    .map((word) => singular(word === 'armour' ? 'armor' : word))
    .sort()
    .join(' ');
}

function hasEntry(list: readonly string[], accepted: readonly string[]): boolean {
  return list.some((entry) => accepted.includes(proficiencyWords(entry)));
}

export function isProficientWithWeapon(weapon: WeaponIdentity, weapons: readonly string[]): boolean {
  const named = [weapon.name, weapon.slug, weapon.base].filter((text) => text !== null).map(proficiencyWords);
  return hasEntry(weapons, [weapon.class, proficiencyWords(`${weapon.class} weapons`), ...named]);
}

export function isProficientWithArmor(category: ArmorClass, armor: readonly string[]): boolean {
  if (category === 'shield') {
    return hasEntry(armor, ['shield']);
  }
  return hasEntry(armor, [category, proficiencyWords(`${category} armor`), proficiencyWords('all armor')]);
}
