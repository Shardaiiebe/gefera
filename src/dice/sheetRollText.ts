import type { TFunction } from 'i18next';
import { advantageLines, advantageParts } from '@/characters/advantageText';
import { rollMarkers, type DerivedAdvantage, type MarkerTarget } from '@/rules/advantages';
import type { AttackPlan, AttackRollRequest } from '@/rules/attackRolls';
import { CREATURE_CRITICAL_RANGE } from '@/rules/creatureRolls';
import { formatBonus } from '@/rules/format';
import type { D20Roll } from '@/rules/rollPlans';
import type { SheetRoll } from './sheetRolls';

function subject(roll: D20Roll, t: TFunction): string {
  switch (roll.kind) {
    case 'check':
    case 'save':
      return t(`abilities.${roll.ability}`);
    case 'skill':
      return t(`skills.${roll.skill}`);
    case 'initiative':
      return '';
    case 'tool':
      return roll.name;
  }
}

function rollOf(request: SheetRoll): D20Roll {
  return request.kind === 'd20' ? request.roll : { kind: 'tool', name: request.tool.name, ability: request.ability };
}

// The number's accessible name holds its visible text: "Roll Strength save +5".
export function rollButtonName(request: SheetRoll, text: string, t: TFunction): string {
  const roll = rollOf(request);
  return t(`rolls.names.${roll.kind}`, { subject: subject(roll, t), bonus: text });
}

export function rollTitle(roll: D20Roll, bonus: number, t: TFunction): string {
  return t(`rolls.titles.${roll.kind}`, { subject: subject(roll, t), bonus: formatBonus(bonus) });
}

// A companion's or an ally's attack, "Bite attack +6": no markers from the owner, a critical on a natural 20.
export function creatureAttackRequest(name: string, plan: AttackPlan, t: TFunction): AttackRollRequest {
  return { name, title: t('rolls.attack.title', { name, bonus: formatBonus(plan.toHit) }), plan, target: null, criticalRange: CREATURE_CRITICAL_RANGE };
}

// What the sheet knows about advantage on the roll: tags that always hold ("Advantage from Rage") and lines with a
// condition for the player to judge.
export function rollAdvantages(advantages: readonly DerivedAdvantage[], target: MarkerTarget, t: TFunction): { tags: string[]; lines: string[] } {
  const { always, conditional } = rollMarkers(advantages, target);
  return { tags: advantageParts(always, t), lines: advantageLines(conditional, t) };
}
