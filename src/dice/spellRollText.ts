import type { TFunction } from 'i18next';
import { damageText, withModifier } from '@/actions/damageText';
import { formatBonus } from '@/rules/format';
import type { RollOutcome } from '@/rules/dice';
import type { SpellLineAt } from '@/rules/spellLine';
import { halfOf, lineDamage, type SpellCopies, type SpellPlan, type SpellSection } from '@/rules/spellRolls';
import { saveDcText } from '@/spells/spellLineText';
import { modifierPartText } from './diceView';

export function sectionTitle(section: Pick<SpellSection, 'kind'>, rider: boolean, t: TFunction): string {
  return t(section.kind === 'hit' && rider ? 'spells.roll.sections.weaponHit' : `spells.roll.sections.${section.kind}`);
}

// "DC 15 DEX · half on save", as the Cast dialog's line puts it.
export function saveText(save: NonNullable<SpellLineAt['save']>, t: TFunction): string {
  const dc = saveDcText(save.dc, save.ability, t);
  return save.half ? [dc, t('spells.line.half')].join(t('dice.separator')) : dc;
}

// A section without dice to roll, as the spell's line reads it: "4 fire", or "1d3 + 2 fire" for a die the app does not
// roll.
export function unrolledText(section: Pick<SpellSection, 'kind'>, line: SpellLineAt, t: TFunction): string {
  if (section.kind === 'heal') {
    const { heal } = line;
    if (heal === null) {
      return '';
    }
    return t(`spells.line.heal.${heal.kind}`, { amount: heal.dice === null ? String(heal.modifier) : withModifier(heal.dice, heal.modifier, t) });
  }
  return lineDamage(line, section.kind)
    .map((part) => damageText({ ...part, versatile: null }, t))
    .join(t('actionsTab.damageJoin'));
}

export function bonusToOneText(bonusToOne: NonNullable<SpellPlan['bonusToOne']>, t: TFunction): string {
  return t('spells.line.bonusToOne', { bonus: formatBonus(bonusToOne.bonus), noun: t(`spells.line.noun.${bonusToOne.noun}`) });
}

// The lines under a section's result: "Half 14" when a save halves it, "11 hit points" for healing.
export function sectionLines(section: Pick<SpellSection, 'kind' | 'half'>, heal: SpellLineAt['heal'], outcome: RollOutcome, t: TFunction): string[] {
  if (section.kind === 'heal') {
    return heal === null ? [] : [t(`spells.line.heal.${heal.kind}`, { amount: String(outcome.total) })];
  }
  return section.half ? [t('spells.roll.half', { amount: halfOf(outcome.total) })] : [];
}

// What a typed roll added up to, above the line saying what it gave: "Your roll 3 · Modifier +4".
export function typedRollLine(value: number, modifier: number, t: TFunction): string {
  return [t('spells.roll.typed', { value }), ...(modifier === 0 ? [] : [modifierPartText(modifier, t)])].join(t('dice.separator'));
}

// The lines under the darts' result: "3 darts · 4 each · 12 total" when they share one roll, then "+3 to one dart", then
// "Half 15" when a save halves them.
export function copiesLines(
  copies: Pick<SpellCopies, 'noun' | 'amount' | 'half' | 'roll'>,
  each: boolean,
  bonusToOne: SpellPlan['bonusToOne'],
  outcome: RollOutcome,
  t: TFunction,
): string[] {
  const dart = outcome.parts.slice(0, copies.roll.parts.length).reduce((sum, part) => sum + part.result.total, 0);
  const shared = [
    t(`spells.line.count.${copies.noun}`, { count: copies.amount }),
    t('spells.roll.each', { amount: dart }),
    t('spells.roll.copiesTotal', { total: dart * copies.amount }),
  ].join(t('dice.separator'));
  return [
    ...(each ? [] : [shared]),
    ...(bonusToOne === null ? [] : [bonusToOneText(bonusToOne, t)]),
    ...(copies.half ? [t('spells.roll.half', { amount: halfOf(outcome.total) })] : []),
  ];
}
