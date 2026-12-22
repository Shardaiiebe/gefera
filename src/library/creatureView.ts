import type { TFunction } from 'i18next';
import { CONDITIONS } from '@/rules/conditions';
import { ABILITIES, abilityModifier } from '@/rules/abilities';
import { formatBonus } from '@/rules/format';
import {
  CREATURE_ACTION_TIMINGS,
  type CreatureAttack,
  type CreatureCondition,
  type CreatureData,
  type CreatureDamage,
  type CreatureNumber,
  type CreatureTerm,
  type CreatureUses,
} from '@/domain/creature';
import { OTHER_SPEED_MODES } from '@/domain/effects';
import type { Fact } from '@/domain/pack';

const SEPARATOR = ' · ';

export const CREATURE_FACTS = [
  'alignment',
  'armorClass',
  'hitPoints',
  'speed',
  'saves',
  'skills',
  'vulnerabilities',
  'resistances',
  'immunities',
  'conditionImmunities',
  'senses',
  'languages',
  'challenge',
  'proficiencyBonus',
] as const;

export type CreatureFactKey = (typeof CREATURE_FACTS)[number];

function termText(term: CreatureTerm, t: TFunction): string {
  const name =
    term.kind === 'abilityModifier'
      ? t('library.creature.terms.abilityModifier', { ability: t(`abilities.${term.ability}`) })
      : term.kind === 'spellLevel'
        ? term.above === 0
          ? t('library.creature.terms.spellLevel')
          : t('library.creature.terms.spellLevelAbove', { level: term.above })
        : t(`library.creature.terms.${term.kind}`);
  return term.times === undefined || term.times === 1 ? name : t('library.creature.times', { times: term.times, term: name });
}

function termsText(terms: readonly CreatureTerm[], t: TFunction): string {
  return terms.map((term) => termText(term, t)).join(' + ');
}

// "13", "13 + proficiency bonus", "proficiency bonus".
export function creatureNumberText(number: CreatureNumber, t: TFunction): string {
  if (typeof number === 'number') {
    return String(number);
  }
  const terms = termsText(number.plus, t);
  return number.base === 0 ? terms : t('library.creature.plus', { base: number.base, terms });
}

// "+4", "+1 + proficiency bonus", "spell attack modifier".
export function creatureBonusText(number: CreatureNumber, t: TFunction): string {
  if (typeof number === 'number') {
    return formatBonus(number);
  }
  const terms = termsText(number.plus, t);
  return number.base === 0 ? terms : t('library.creature.plus', { base: formatBonus(number.base), terms });
}

// "2d8 + 2" from the hit dice and Constitution, "d8 × class level" when the owner sets the count.
export function hitDiceText(creature: Pick<CreatureData, 'hitPoints' | 'scores'>, t: TFunction): string | null {
  const { dice } = creature.hitPoints;
  if (dice === null) {
    return null;
  }
  if (typeof dice.count !== 'number') {
    return t('library.creature.hitDiceTimes', { die: dice.die, count: creatureNumberText(dice.count, t) });
  }
  const bonus = dice.count * abilityModifier(creature.scores.con);
  const parts = { count: dice.count, die: dice.die, bonus: Math.abs(bonus) };
  return bonus === 0
    ? t('library.creature.hitDice', parts)
    : t(bonus > 0 ? 'library.creature.hitDicePlus' : 'library.creature.hitDiceMinus', parts);
}

export function otherSpeedTexts(speed: CreatureData['speed'], t: TFunction): string[] {
  return OTHER_SPEED_MODES.flatMap((mode) => {
    const feet = speed[mode];
    if (feet === undefined) {
      return [];
    }
    const text = t('library.creature.otherSpeed', { mode: t(`library.creature.speedModes.${mode}`), feet });
    return [mode === 'fly' && speed.hover === true ? t('library.creature.hover', { speed: text }) : text];
  });
}

export function speedText(speed: CreatureData['speed'], t: TFunction): string {
  return [t('library.creature.walk', { feet: speed.walk }), ...otherSpeedTexts(speed, t)].join(t('automation.namesSeparator'));
}

function conditionName(condition: CreatureCondition, t: TFunction): string {
  const known = CONDITIONS.find((each) => each === condition);
  return known === undefined ? t('library.creature.exhaustion') : t(`spells.line.conditions.${known}`);
}

function damagePartText(part: CreatureDamage, t: TFunction): string {
  const amount =
    part.dice === null
      ? creatureNumberText(part.bonus, t)
      : part.bonus === 0
        ? part.dice
        : typeof part.bonus === 'number' && part.bonus < 0
          ? t('library.creature.damageMinus', { dice: part.dice, bonus: -part.bonus })
          : t('library.creature.damageWithDice', { dice: part.dice, bonus: creatureNumberText(part.bonus, t) });
  return t('library.creature.damage', { amount, type: part.type });
}

// "2d4 + 2 piercing", "1d6 fire plus 1 poison", empty for none.
export function attackDamageText(attack: Pick<CreatureAttack, 'damage'>, t: TFunction): string {
  return attack.damage.map((part) => damagePartText(part, t)).join(t('library.creature.damageSeparator'));
}

// "Melee attack · +4 to hit · reach 5 ft · 2d4 + 2 piercing", the prose apart.
export function attackLine(attack: CreatureAttack, t: TFunction): string {
  const { range } = attack;
  const distance =
    attack.reach !== null
      ? t('library.creature.reach', { feet: attack.reach })
      : range === null
        ? null
        : range.long === null
          ? t('library.creature.range', { normal: range.normal })
          : t('library.creature.rangeLong', { normal: range.normal, long: range.long });
  const damage = attackDamageText(attack, t);
  return [
    t(`library.creature.attackTypes.${attack.type}`),
    t('library.creature.toHit', { bonus: creatureBonusText(attack.toHit, t) }),
    ...(distance === null ? [] : [distance]),
    ...(damage === '' ? [] : [damage]),
  ].join(SEPARATOR);
}

export function usesText(uses: CreatureUses, t: TFunction): string {
  switch (uses.kind) {
    case 'perDay':
      return t('library.creature.uses.perDay', { count: uses.count });
    case 'recharge':
      return uses.min === 6 ? t('library.creature.uses.rechargeSix') : t('library.creature.uses.recharge', { min: uses.min });
    case 'rest':
      return t(`library.creature.uses.${uses.rest}`, { count: uses.count });
  }
}

const TIMING_HEADINGS = { action: 'actions', bonusAction: 'bonusActions', reaction: 'reactions' } as const satisfies Record<
  (typeof CREATURE_ACTION_TIMINGS)[number],
  string
>;

export interface ActionGroup {
  timing: (typeof CREATURE_ACTION_TIMINGS)[number];
  heading: string;
  attacks: CreatureAttack[];
  actions: CreatureData['actions'];
}

// The action groups the creature has, headed as in a stat block: its attacks are actions.
export function actionGroups(creature: Pick<CreatureData, 'attacks' | 'actions'>, t: TFunction): ActionGroup[] {
  return CREATURE_ACTION_TIMINGS.map((timing) => ({
    timing,
    heading: t(`library.creature.${TIMING_HEADINGS[timing]}`),
    attacks: timing === 'action' ? creature.attacks : [],
    actions: creature.actions.filter((action) => action.timing === timing),
  })).filter((group) => group.attacks.length + group.actions.length > 0);
}

export function scoreTexts(scores: CreatureData['scores']): { ability: (typeof ABILITIES)[number]; score: number; modifier: string }[] {
  return ABILITIES.map((ability) => ({ ability, score: scores[ability], modifier: formatBonus(abilityModifier(scores[ability])) }));
}

function listed(values: readonly string[], t: TFunction): string | null {
  return values.length === 0 ? null : values.join(t('automation.namesSeparator'));
}

// The stat block's lines from Armour class to Proficiency bonus, each only when the creature has it and isn't left out.
export function creatureFacts(creature: CreatureData, t: TFunction, omit: readonly CreatureFactKey[] = []): Fact[] {
  const { armorClass, hitPoints } = creature;
  const armor = creatureNumberText(armorClass.value, t);
  const average = creatureNumberText(hitPoints.average, t);
  const dice = hitDiceText(creature, t);
  const named = (name: string, bonus: CreatureNumber) => t('library.creature.named', { name, bonus: creatureBonusText(bonus, t) });
  const senses = [
    ...creature.senses.map(({ sense, range }) => t('library.creature.sense', { sense: t(`library.creature.senseNames.${sense}`), range })),
    t('library.creature.passivePerception', { value: creatureNumberText(creature.passivePerception, t) }),
  ];
  const lines: [CreatureFactKey, string | null][] = [
    ['alignment', creature.alignment],
    ['armorClass', armorClass.note === null ? armor : t('library.creature.withNote', { value: armor, note: armorClass.note })],
    ['hitPoints', dice === null ? average : [average, dice].join(SEPARATOR)],
    ['speed', speedText(creature.speed, t)],
    ['saves', listed(creature.saves.map(({ ability, bonus }) => named(t(`abilityShort.${ability}`), bonus)), t)],
    ['skills', listed(creature.skills.map(({ skill, bonus }) => named(t(`skills.${skill}`), bonus)), t)],
    ['vulnerabilities', listed(creature.vulnerabilities, t)],
    ['resistances', listed(creature.resistances, t)],
    ['immunities', listed(creature.immunities, t)],
    ['conditionImmunities', listed(creature.conditionImmunities.map((condition) => conditionName(condition, t)), t)],
    ['senses', senses.join(t('automation.namesSeparator'))],
    ['languages', creature.languages ?? t('library.creature.noLanguages')],
    ['challenge', creature.challenge],
    ['proficiencyBonus', creatureBonusText(creature.proficiencyBonus, t)],
  ];
  return lines.flatMap(([key, value]) => (value === null || omit.includes(key) ? [] : [{ label: t(`library.creature.facts.${key}`), value }]));
}
