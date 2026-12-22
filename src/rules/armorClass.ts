import { CHARACTER_LIMITS } from '@/domain/character';
import type { AC_FORMULA_WHEN, ArmorClass, ArmorData, When } from '@/domain/effects';
import type { Ability } from './abilities';
import { isProficientWithArmor } from './proficiencyMatch';
import { whenHolds, type WhenState } from './when';

export interface EquippedArmor {
  name: string;
  armor: ArmorData;
}

export interface AcFormula {
  source: string;
  base: number;
  add: readonly Ability[];
  shield: boolean;
  when: (typeof AC_FORMULA_WHEN)[number];
}

export interface AcBonus {
  source: string;
  value: number;
  when: When;
}

export interface ArmorClassInput {
  abilityModifiers: Readonly<Record<Ability, number>>;
  strength: number;
  equipped: readonly EquippedArmor[];
  formulas: readonly AcFormula[];
  bonuses: readonly AcBonus[];
  armorProficiencies: readonly string[];
  // How many weapons are equipped, for a bonus that holds with one.
  weapons: number;
  override: number | null;
}

export type AcPart =
  | { kind: 'unarmored'; value: number }
  | { kind: 'armor'; name: string; value: number }
  | { kind: 'formula'; source: string; value: number }
  | { kind: 'ability'; ability: Ability; value: number }
  | { kind: 'magic'; name: string; value: number }
  | { kind: 'shield'; name: string; value: number }
  | { kind: 'bonus'; source: string; value: number };

export type AcWarning =
  | { kind: 'notProficient'; category: ArmorClass }
  | { kind: 'strength'; name: string; strength: number }
  | { kind: 'severalArmors' }
  | { kind: 'severalShields' };

export interface ArmorClassResult {
  value: number;
  edited: boolean;
  parts: AcPart[];
  warnings: AcWarning[];
}

const UNARMORED_BASE = 10;
export const SHIELD_BONUS = 2;

const total = (parts: readonly AcPart[]): number => parts.reduce((sum, part) => sum + part.value, 0);

function magic(name: string, bonus: number): AcPart[] {
  return bonus === 0 ? [] : [{ kind: 'magic', name, value: bonus }];
}

function armorCandidate({ name, armor }: EquippedArmor, dexterity: number): AcPart[] {
  const dex = armor.maxDex === null ? dexterity : Math.min(dexterity, armor.maxDex);
  return [
    { kind: 'armor', name, value: armor.base },
    ...(armor.dexBonus ? [{ kind: 'ability', ability: 'dex', value: dex } as const] : []),
    ...magic(name, armor.bonus),
  ];
}

function unarmored(dexterity: number): AcPart[] {
  return [
    { kind: 'unarmored', value: UNARMORED_BASE },
    { kind: 'ability', ability: 'dex', value: dexterity },
  ];
}

function formulaCandidate(formula: AcFormula, abilityModifiers: Readonly<Record<Ability, number>>): AcPart[] {
  return [
    { kind: 'formula', source: formula.source, value: formula.base },
    ...formula.add.map((ability): AcPart => ({ kind: 'ability', ability, value: abilityModifiers[ability] })),
  ];
}

function best(candidates: readonly AcPart[][]): AcPart[] {
  const [first, ...rest] = candidates;
  return rest.reduce((winner, candidate) => (total(candidate) > total(winner) ? candidate : winner), first ?? []);
}

function shieldParts({ name, armor }: EquippedArmor): AcPart[] {
  return [{ kind: 'shield', name, value: SHIELD_BONUS }, ...magic(name, armor.bonus)];
}

// SRD 5.1 p. 63, Heavy Armor: armour with a Strength entry "reduces the wearer's speed by 10 feet unless the wearer
// has a Strength score equal to or higher than the listed score".
export const HEAVY_ARMOR_SLOWDOWN = 10;

export function tooHeavy(armor: ArmorData, strength: number): boolean {
  return armor.category !== 'shield' && armor.strength !== null && strength < armor.strength;
}

function warningsFor(
  bodyArmor: readonly EquippedArmor[],
  shields: readonly EquippedArmor[],
  { strength, armorProficiencies }: ArmorClassInput,
): AcWarning[] {
  const categories = [...new Set([...bodyArmor, ...shields].map(({ armor }) => armor.category))];
  return [
    ...categories
      .filter((category) => !isProficientWithArmor(category, armorProficiencies))
      .map((category): AcWarning => ({ kind: 'notProficient', category })),
    ...bodyArmor
      .filter(({ armor }) => tooHeavy(armor, strength))
      .map(({ name, armor }): AcWarning => ({ kind: 'strength', name, strength: armor.strength ?? 0 })),
    ...(bodyArmor.length > 1 ? [{ kind: 'severalArmors' } as const] : []),
    ...(shields.length > 1 ? [{ kind: 'severalShields' } as const] : []),
  ];
}

export function armorClass(input: ArmorClassInput): ArmorClassResult {
  const { abilityModifiers, equipped, formulas, bonuses, weapons, override } = input;
  const bodyArmor = equipped.filter(({ armor }) => armor.category !== 'shield');
  const shields = equipped.filter(({ armor }) => armor.category === 'shield');
  const state: WhenState = {
    armor: bodyArmor.length > 0,
    mediumArmor: bodyArmor.some(({ armor }) => armor.category === 'medium'),
    heavyArmor: bodyArmor.some(({ armor }) => armor.category === 'heavy'),
    shield: shields.length > 0,
    weapons,
    proficient: null,
    conscious: true,
  };
  const base = best([
    ...bodyArmor.map((armor) => armorCandidate(armor, abilityModifiers.dex)),
    ...formulas
      .filter((formula) => whenHolds(formula.when, state) && (formula.shield || !state.shield))
      .map((formula) => formulaCandidate(formula, abilityModifiers)),
    ...(state.armor ? [] : [unarmored(abilityModifiers.dex)]),
  ]);
  const parts = [
    ...base,
    ...best(shields.map(shieldParts)),
    ...bonuses
      .filter((bonus) => whenHolds(bonus.when, state))
      .map((bonus): AcPart => ({ kind: 'bonus', source: bonus.source, value: bonus.value })),
  ];
  const { min, max } = CHARACTER_LIMITS.armorClass;
  return {
    value: override ?? Math.min(max, Math.max(min, total(parts))),
    edited: override !== null,
    parts,
    warnings: warningsFor(bodyArmor, shields, input),
  };
}
