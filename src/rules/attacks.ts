import { MARTIAL_ARTS_DICE, type WeaponData, type WeaponScope } from '@/domain/effects';
import type { Ability } from './abilities';
import { isProficientWithWeapon } from './proficiencyMatch';

export interface EquippedWeapon {
  name: string;
  slug: string | null;
  // The character's item it is, for an equipped weapon.
  itemId?: string;
  weapon: WeaponData;
  // Bonuses an item's effects give this weapon alone, on top of its own +N.
  itemBonus?: { attack: number; damage: number };
  natural?: NaturalWeapon;
}

// A weapon of the character's own body: the feature it comes from, the abilities it can use (the best counts), and
// its reach in feet when longer than the usual 5. `unarmed`: its attacks are unarmed strikes (the Astral arms).
export interface NaturalWeapon {
  from: string;
  abilities: readonly Ability[];
  proficient: boolean;
  reach: number | null;
  magical: boolean;
  unarmed: boolean;
}

export interface AttackBonus {
  to: 'attack' | 'damage';
  value: number;
  weapon: 'melee' | 'oneHandedMelee' | 'strengthMelee' | 'ranged' | null;
}

export interface FeatureNote {
  label: string;
  value: string;
}

export interface AttackInput {
  weapons: readonly EquippedWeapon[];
  abilityModifiers: Readonly<Record<Ability, number>>;
  proficiencyBonus: number;
  weaponProficiencies: readonly string[];
  bonuses: readonly AttackBonus[];
  notes: readonly FeatureNote[];
}

export interface AttackDamage {
  // null for a plain unarmed strike, whose damage is the modifier alone.
  dice: string | null;
  versatile: { dice: string; modifier: number } | null;
  modifier: number;
  type: string;
}

export type AttackScope = Exclude<WeaponScope, 'thisItem'>;

export interface Attack {
  source: { kind: 'weapon'; name: string } | { kind: 'natural'; name: string; from: string; unarmed: boolean } | { kind: 'unarmed' };
  // The character's item the attack is made with, null for a natural weapon or an unarmed strike.
  itemId: string | null;
  mode: 'melee' | 'ranged' | 'thrown';
  // The weapon scopes whose bonuses reach the attack roll.
  scopes: readonly AttackScope[];
  ability: Ability;
  proficient: boolean;
  toHit: number;
  damage: AttackDamage | null;
  range: { normal: number; long: number } | null;
  // A natural weapon's reach and whether it counts as magical.
  reach: number | null;
  magical: boolean;
}

// The one place a note is read by its label: the Martial Arts die replaces the unarmed strike's 1 and lets Dex apply,
// and is the die of a natural weapon whose dice are the Martial Arts die.
export const MARTIAL_ARTS_NOTE = 'Martial Arts die';

function martialArtsDie(notes: readonly FeatureNote[]): string | undefined {
  return notes.find((note) => note.label === MARTIAL_ARTS_NOTE)?.value;
}

// Without the Martial Arts die, such a weapon deals the unarmed strike's 1.
export function naturalDice(dice: string, notes: readonly FeatureNote[]): string {
  return dice === MARTIAL_ARTS_DICE ? (martialArtsDie(notes) ?? '1') : dice;
}

function bonusTo(bonuses: readonly AttackBonus[], to: AttackBonus['to'], scopes: readonly AttackBonus['weapon'][]): number {
  return bonuses
    .filter((bonus) => bonus.to === to && (bonus.weapon === null || scopes.includes(bonus.weapon)))
    .reduce((sum, bonus) => sum + bonus.value, 0);
}

function better(modifiers: Readonly<Record<Ability, number>>): Ability {
  return modifiers.dex > modifiers.str ? 'dex' : 'str';
}

function best(abilities: readonly Ability[], modifiers: Readonly<Record<Ability, number>>): Ability {
  return abilities.reduce<Ability>((held, ability) => (modifiers[ability] > modifiers[held] ? ability : held), abilities[0] ?? 'str');
}

// SRD 5.1, Equipment, Weapons: Dex for ranged weapons, Str for melee weapons, either for finesse. A thrown melee
// weapon keeps its melee ability.
function weaponAbility({ range, properties }: WeaponData, modifiers: Readonly<Record<Ability, number>>): Ability {
  if (properties.includes('finesse')) {
    return better(modifiers);
  }
  return range === 'ranged' ? 'dex' : 'str';
}

function weaponAttacks(entry: EquippedWeapon, input: AttackInput): Attack[] {
  const { weapon, itemBonus = { attack: 0, damage: 0 }, natural } = entry;
  const { abilityModifiers, proficiencyBonus, weaponProficiencies, bonuses } = input;
  const ability = natural === undefined ? weaponAbility(weapon, abilityModifiers) : best(natural.abilities, abilityModifiers);
  const identity = { name: entry.name, slug: entry.slug, base: weapon.base, class: weapon.class };
  const proficient = natural?.proficient ?? isProficientWithWeapon(identity, weaponProficiencies);
  const modifier = abilityModifiers[ability];
  const melee = weapon.range === 'melee';
  // The line is the weapon held in one hand where it can be; a versatile weapon's two-handed die is not. A natural
  // weapon is held in no hand.
  const oneHanded = natural === undefined && melee && !weapon.properties.includes('two-handed');
  const damageModifier = modifier + weapon.bonus + itemBonus.damage;
  const lineWith = (mode: Attack['mode'], scopes: readonly AttackScope[], range: Attack['range']): Attack => {
    const grip = oneHanded ? [...scopes, 'oneHandedMelee' as const] : scopes;
    return {
      source:
        natural === undefined ? { kind: 'weapon', name: entry.name } : { kind: 'natural', name: entry.name, from: natural.from, unarmed: natural.unarmed },
      itemId: entry.itemId ?? null,
      mode,
      scopes: grip,
      ability,
      proficient,
      toHit: modifier + (proficient ? proficiencyBonus : 0) + weapon.bonus + itemBonus.attack + bonusTo(bonuses, 'attack', grip),
      damage:
        weapon.damage === null
          ? null
          : {
              dice: weapon.damage.dice,
              versatile: weapon.versatile === null ? null : { dice: weapon.versatile, modifier: damageModifier + bonusTo(bonuses, 'damage', scopes) },
              modifier: damageModifier + bonusTo(bonuses, 'damage', grip),
              type: weapon.damage.type,
            },
      range,
      reach: natural?.reach ?? null,
      magical: natural?.magical ?? false,
    };
  };
  const line = lineWith(weapon.range, melee && ability === 'str' ? ['melee', 'strengthMelee'] : [weapon.range], weapon.range === 'ranged' ? weapon.reach : null);
  // A thrown weapon makes "a ranged attack" (SRD 5.1, Weapon Properties, Thrown), so melee bonuses (Rage, Song of
  // Victory) leave it out, and it is no ranged weapon (Archery). The weapon stays in one hand until thrown, so a
  // one-handed bonus (Dueling) stays.
  const thrown = melee && weapon.properties.includes('thrown');
  return thrown ? [line, lineWith('thrown', [], weapon.reach)] : [line];
}

// SRD 5.1 p. 95: an unarmed strike "deals bludgeoning damage equal to 1 + your Strength modifier. You are proficient
// with your unarmed strikes." It is a melee weapon attack (the same page), so melee bonuses reach it, but it is held in
// no hand, so a one-handed bonus (Dueling) doesn't.
function unarmedStrike({ abilityModifiers, proficiencyBonus, bonuses, notes }: AttackInput): Attack {
  const martialArts = martialArtsDie(notes);
  const ability = martialArts === undefined ? 'str' : better(abilityModifiers);
  const modifier = abilityModifiers[ability];
  const scopes: AttackScope[] = ability === 'str' ? ['melee', 'strengthMelee'] : ['melee'];
  return {
    source: { kind: 'unarmed' },
    itemId: null,
    mode: 'melee',
    scopes,
    ability,
    proficient: true,
    toHit: modifier + proficiencyBonus + bonusTo(bonuses, 'attack', scopes),
    damage: {
      dice: martialArts ?? null,
      versatile: null,
      modifier: modifier + (martialArts === undefined ? 1 : 0) + bonusTo(bonuses, 'damage', scopes),
      type: 'bludgeoning',
    },
    range: null,
    reach: null,
    magical: false,
  };
}

export function attacks(input: AttackInput): Attack[] {
  return [...input.weapons.flatMap((weapon) => weaponAttacks(weapon, input)), unarmedStrike(input)];
}

// SRD 5.1, each class's Spellcasting Ability: attack modifier = proficiency bonus + ability modifier, save DC = 8 +
// both.
export function spellAttackBonus(abilityModifier: number, proficiencyBonus: number): number {
  return proficiencyBonus + abilityModifier;
}

export function spellSaveDc(abilityModifier: number, proficiencyBonus: number): number {
  return 8 + proficiencyBonus + abilityModifier;
}
