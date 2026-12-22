import type { TFunction } from 'i18next';
import type { AttackDamage } from '@/rules/attacks';

// "1d8 + 3", "1d6 - 1", "1d4": dice with a number added.
export function withModifier(dice: string, modifier: number, t: TFunction): string {
  if (modifier === 0) {
    return dice;
  }
  return t(modifier > 0 ? 'actionsTab.dicePlus' : 'actionsTab.diceMinus', { dice, amount: Math.abs(modifier) });
}

// The damage without its type: "1d8 + 3", "1d8 (1d10) + 3", "1" for a plain unarmed strike.
export function damageAmountText({ dice, versatile, modifier }: AttackDamage, t: TFunction): string {
  if (dice === null) {
    return String(modifier);
  }
  if (versatile === null) {
    return withModifier(dice, modifier, t);
  }
  if (versatile.modifier === modifier) {
    return withModifier(t('actionsTab.versatile', { dice, versatile: versatile.dice }), modifier, t);
  }
  return t('actionsTab.versatile', { dice: withModifier(dice, modifier, t), versatile: withModifier(versatile.dice, versatile.modifier, t) });
}

export function damageText(damage: AttackDamage, t: TFunction): string {
  const { dice, modifier, type } = damage;
  if (dice === null) {
    return t('actionsTab.damageFlat', { amount: modifier, type });
  }
  return t('actionsTab.damage', { dice: damageAmountText(damage, t), type });
}
