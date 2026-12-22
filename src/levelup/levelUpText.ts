import type { TFunction } from 'i18next';
import { namedAfter, pickName, pickNameInText } from '@/characters/automationText';
import type { ClassProgression } from '@/domain/effects';
import type { Library } from '@/domain/library';
import { formatBonus } from '@/rules/format';
import type { XpStatus } from './levelling';
import type { LevelUpStep, StepRefusal, SwapGroupStep, SwapGroupTarget } from './levelUpPlan';
import type { SummaryRow } from './levelUpSummary';

type HitPointsStep = Extract<LevelUpStep, { kind: 'hitPoints' }>;

function namesText(names: readonly string[], t: TFunction): string {
  return names.join(t('automation.namesSeparator'));
}

export function summaryRowText(row: SummaryRow, library: Library, t: TFunction): string {
  switch (row.kind) {
    case 'maxHitPoints':
      return t('levelUp.summary.maxHitPoints', { gained: formatBonus(row.to - row.from), from: row.from, to: row.to });
    case 'features':
      return t('levelUp.summary.features', { names: namesText(row.names, t) });
    case 'spells':
      return t('levelUp.summary.spells', { names: namesText(row.names, t) });
    case 'slots':
      return t('levelUp.summary.slots', {
        slots: namesText(row.slots.map((slot) => t('levelUp.summary.slot', { level: slot.level, count: slot.count })), t),
      });
    case 'pactSlots':
      return t('levelUp.summary.pactSlots', { count: row.count, level: row.level });
    case 'cantrips':
    case 'spellsKnown':
    case 'spellbook':
    case 'resource':
      return t(`levelUp.summary.${row.kind}`, { name: row.name, from: row.from, to: row.to });
    case 'improvement':
      return t('levelUp.summary.improvement', {
        bonuses: namesText(row.bonuses.map(({ ability, bonus }) => t('levelUp.summary.bonus', { ability: t(`abilities.${ability}`), bonus: formatBonus(bonus) })), t),
      });
    case 'feat':
      return t('levelUp.summary.feat', { name: row.name });
    case 'choice': {
      const source = row.choice.source.name;
      const names = row.choice.picked.map((pick) => pickName(row.choice, pick, library, t));
      return names.every((name) => namedAfter(name, source))
        ? namesText(names, t)
        : t('levelUp.summary.choice', { source, names: namesText(names, t) });
    }
    case 'swap':
      return t('levelUp.summary.swap', {
        source: row.choice.source.name,
        out: pickName(row.choice, row.out, library, t),
        in: pickName(row.choice, row.in, library, t),
      });
    case 'spellSwap':
      return t('levelUp.summary.swap', { source: row.name, out: row.out, in: row.in });
    case 'proficiencyBonus':
      return t('levelUp.summary.proficiencyBonus', { bonus: formatBonus(row.value) });
    case 'prepare':
      return t('levelUp.summary.prepare');
  }
}

export function xpText({ xp, next, nextLevel }: XpStatus, t: TFunction): string {
  return next === null ? t('levelUp.xp.total', { xp }) : t('levelUp.xp.next', { xp, next, level: nextLevel });
}

export function averageText({ average, constitution }: HitPointsStep, t: TFunction): string {
  const total = average + constitution;
  if (constitution === 0) {
    return t('levelUp.hitPoints.average', { die: average, total });
  }
  return t(constitution > 0 ? 'levelUp.hitPoints.averagePlus' : 'levelUp.hitPoints.averageMinus', {
    die: average,
    constitution: Math.abs(constitution),
    total,
  });
}

export function refusalText(refusal: StepRefusal, library: Library, t: TFunction): string {
  switch (refusal.kind) {
    case 'roll':
      return t('sheet.rangeError', { min: 1, max: refusal.max });
    case 'replace':
      return t('levelUp.refusals.replace', { name: pickNameInText(refusal.choice, refusal.pick, library, t) });
    default:
      return t(`levelUp.refusals.${refusal.kind}`);
  }
}

// What a group step may replace: the entry that makes the choice, with its picks when another target has the same name
// (Bardic Versatility's two Expertise features).
export function swapTargetText(step: SwapGroupStep, target: SwapGroupTarget, library: Library, t: TFunction): string {
  if (target.kind === 'cantrips') {
    return t('levelUp.swap.cantrip');
  }
  const { name, choice, held } = target;
  const shared = step.targets.some((other) => other !== target && other.kind === 'choice' && other.name === name);
  return shared ? t('levelUp.swap.targetPicks', { name, picks: namesText(held.map((pick) => pickName(choice, pick, library, t)), t) }) : name;
}

// "Strength 13 or Dexterity 13": any of the outer list, all of each inner one (SRD 5.1 Multiclassing).
export function prerequisitesText(prerequisites: ClassProgression['multiclass']['prerequisites'], t: TFunction): string {
  return prerequisites
    .map((all) => all.map(({ ability, min }) => t('levelUp.class.need', { ability: t(`abilities.${ability}`), min })).join(t('levelUp.class.and')))
    .join(t('levelUp.class.or'));
}

export function dialogTitle(level: number, target: number | null, t: TFunction): string {
  return target === null ? t('levelUp.title', { level }) : t('levelUp.chainTitle', { level, target });
}

export function levelledUpAtText(at: number, t: TFunction): string {
  return t('levelUp.undo.at', { at: new Date(at), formatParams: { at: { dateStyle: 'medium', timeStyle: 'short' } } });
}

interface Count {
  have: number;
  max: number;
}

// The class's whole line counts the step's picks in `have`; the step asks only for what the known ones leave open.
export function stepPickCount({ have, max }: Count, picked: number): Count {
  return { have: picked, max: max - (have - picked) };
}

export function countText({ have, max }: Count, t: TFunction): string {
  return have > max ? t('creationRules.tooMany', { over: have - max }) : t('creationRules.picked', { picked: have, count: max });
}
