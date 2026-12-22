import type { TFunction } from 'i18next';
import { rollText, type RolledPart, type RollLabel, type RollOutcome } from '@/rules/dice';
import { dieText, rollLabel, valueGroups } from './diceView';

function subjectText(label: RollLabel, t: TFunction): string {
  switch (label.kind) {
    case 'check':
    case 'save':
      return t(`abilities.${label.ability}`);
    case 'skill':
      return t(`skills.${label.skill}`);
    case 'initiative':
    case 'deathSave':
    case 'hitDice':
    case 'hitPoints':
    case 'startingGold':
      return '';
    case 'tool':
    case 'attack':
    case 'damage':
    case 'healing':
    case 'regain':
      return label.name;
  }
}

// Starting gold's dice are multiplied after the roll: "5d4 × 10".
export function timesOf(label: RollLabel | null): number {
  return label?.kind === 'startingGold' ? label.times : 1;
}

function labelWords(label: RollLabel, t: TFunction): string[] {
  const copy = label.kind === 'attack' || label.kind === 'damage' ? label.copy : null;
  const count = label.kind === 'damage' ? label.count : null;
  const part = label.kind === 'damage' ? label.part : null;
  return [
    ...(label.by === undefined ? [] : [label.by]),
    t(`dice.labels.${label.kind}`, { subject: subjectText(label, t) }),
    ...(copy === null ? [] : [t(`dice.copies.${copy.noun}`, { index: copy.index })]),
    ...(count === null ? [] : [t(`spells.line.count.${count.noun}`, { count: count.amount })]),
    ...(part === null ? [] : [t(`dice.parts.${part}`)]),
  ];
}

function joined(words: readonly string[], t: TFunction): string {
  return words.join(t('dice.separator'));
}

// A roll for several darts holds one run of parts per dart, maybe a bonus after them: its roll text is one dart's.
function rolledParts(label: RollLabel | null, outcome: RollOutcome): readonly RolledPart[] {
  const count = label?.kind === 'damage' ? label.count : null;
  return count === null ? outcome.parts : outcome.parts.slice(0, Math.floor(outcome.parts.length / count.amount));
}

function outcomeRollText(label: RollLabel | null, outcome: RollOutcome, t: TFunction): string {
  const roll = rolledParts(label, outcome)
    .map((part) => rollLabel(part.result.spec, t))
    .join(' + ');
  const times = timesOf(label);
  return times === 1 ? roll : t('dice.times', { roll, times });
}

// Several damage types each get their own subtotal before the total.
export function splitsTotal(outcome: RollOutcome): boolean {
  return outcome.parts.filter((part) => part.type !== null).length > 1;
}

// The dice a feat raised to its minimum: "Durable minimum 4 on 1 die".
export function minimumText(label: RollLabel | null, t: TFunction): string[] {
  const minimum = label?.kind === 'hitDice' ? label.minimum : undefined;
  return minimum === undefined ? [] : [t('dice.minimum', { name: minimum.name, value: minimum.value, count: minimum.raised })];
}

// The line above a result: what was rolled. A critical shows as a tag beside the total instead.
export function rollCaption(label: RollLabel | null, outcome: RollOutcome, t: TFunction): string {
  return joined([...(label === null ? [] : labelWords(label, t)), outcomeRollText(label, outcome, t), ...minimumText(label, t)], t);
}

export function historyText(label: RollLabel | null, outcome: RollOutcome, t: TFunction): string {
  const caption = rollCaption(label, outcome, t);
  if (outcome.critical) {
    return joined([caption, t('dice.critical')], t);
  }
  return label?.kind === 'attack' && label.critical === true ? joined([caption, t('rolls.attack.criticalHit')], t) : caption;
}

export function naturalText(outcome: RollOutcome, t: TFunction): string | null {
  return outcome.natural === 20 ? t('dice.natural20') : outcome.natural === 1 ? t('dice.natural1') : null;
}

function announcedRoll(label: RollLabel | null, outcome: RollOutcome, t: TFunction): string {
  const only = outcome.parts.length === 1 ? outcome.parts[0]?.result.spec : undefined;
  const roll = rolledParts(label, outcome)
    .map((part) => rollText(part.result.spec))
    .join(' + ');
  const times = timesOf(label);
  if (times !== 1) {
    return t('dice.announce.rollTimes', { roll, times });
  }
  if (only?.mode === 'advantage') {
    return t('dice.announce.rollAdvantage', { roll });
  }
  return only?.mode === 'disadvantage' ? t('dice.announce.rollDisadvantage', { roll }) : t('dice.announce.roll', { roll });
}

export function announcement(label: RollLabel | null, outcome: RollOutcome, t: TFunction): string {
  const split = splitsTotal(outcome);
  const parts = outcome.parts.flatMap((part) => [
    ...valueGroups(part.result).map((group) =>
      t('dice.announce.values', {
        die: dieText(group.sides, t),
        values: group.dice
          .map((die) => (die.kept ? String(die.value) : t('dice.announce.notCounted', { value: die.value })))
          .join(', '),
      }),
    ),
    ...(split && part.type !== null ? [t('dice.announce.partTotal', { total: part.result.total, type: part.type })] : []),
  ]);
  const natural =
    outcome.natural === 20 ? [t('dice.announce.natural20')] : outcome.natural === 1 ? [t('dice.announce.natural1')] : [];
  return [
    ...(label === null ? [] : [t('dice.announce.label', { label: joined(labelWords(label, t), t) })]),
    announcedRoll(label, outcome, t),
    ...(outcome.critical ? [t('dice.announce.critical')] : []),
    t('dice.announce.total', { total: outcome.total }),
    ...parts,
    ...minimumText(label, t).map((text) => t('dice.announce.label', { label: text })),
    ...natural,
  ].join(' ');
}
