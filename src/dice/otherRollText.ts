import type { TFunction } from 'i18next';
import { PLAY_LIMITS, type DeathSaves } from '@/domain/play';
import type { RollLabel, RollOutcome } from '@/rules/dice';
import { deathSaveStatus, type DeathSaveRoll } from '@/rules/deathSaves';
import { dieText, modifierPartText, valueGroups } from './diceView';
import { minimumText, timesOf } from './rollText';

// The muted line under a field a roll filled: "Rolled 12 · d8: 5, 3 · Modifier +4", "Rolled 120 · d4: 3, 2, 4, 1, 2 · × 10",
// "Rolled 11 · d8: 1, 5 · Modifier +4 · Durable minimum 4 on 1 die".
export function rolledLine(label: RollLabel | null, outcome: RollOutcome, t: TFunction): string {
  const parts = outcome.parts.flatMap(({ result }) => [
    ...valueGroups(result).map((group) =>
      t('rolls.fill.values', { die: dieText(group.sides, t), values: group.dice.map((die) => String(die.value)).join(', ') }),
    ),
    ...(result.spec.modifier === 0 ? [] : [modifierPartText(result.spec.modifier, t)]),
  ]);
  const times = timesOf(label);
  return [
    t('rolls.fill.rolled', { total: outcome.total }),
    ...parts,
    ...minimumText(label, t),
    ...(times === 1 ? [] : [t('rolls.fill.times', { times })]),
  ].join(t('dice.separator'));
}

// What a rolled death save marked, with the saves after it: "Failure, 3 of 3. Dead."
export function deathSaveText(roll: DeathSaveRoll, saves: DeathSaves, t: TFunction): string {
  if (roll === 'oneHitPoint') {
    return t('deathSaves.rolled.oneHitPoint');
  }
  const status = deathSaveStatus(saves);
  const marked = roll === 'success' ? saves.successes : saves.failures;
  return [
    t(`deathSaves.rolled.${roll}`, { marked, max: PLAY_LIMITS.deathSaves.max }),
    ...(status === 'stable' ? [t('deathSaves.nowStable')] : status === 'dead' ? [t('deathSaves.nowDead')] : []),
  ].join(' ');
}
