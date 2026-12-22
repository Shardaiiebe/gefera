import type { CreatureData, CreatureNumber, CreatureProficiencyTarget, CreatureRule, CreatureType } from '@/domain/creature';
import { CREATURE_LIMITS } from '@/domain/packSchema';
import { ABILITIES, abilityModifier, type Ability } from './abilities';
import { creatureNumbers, needsCasting, resolveCreatureNumber, type CreatureTermContext } from './creatureNumbers';
import type { BonusPart } from './derive';
import type { SheetSource } from './deriveSources';
import { SKILL_ABILITY } from './skills';

// A creature rule as the sheet holds it: a minimum of hit points already worked out against its own source.
export type AppliedCreatureRule = Exclude<CreatureRule, { rule: 'minHitPoints' }> | { rule: 'minHitPoints'; value: number };

export interface SourcedCreatureRule {
  rule: AppliedCreatureRule;
  source: SheetSource;
}

export interface CompanionSheet {
  // Every number resolved against the owner, with the rules applied.
  creature: CreatureData;
  // The picked type, else the creature's own.
  creatureType: CreatureType;
  // Kept in a stat block's range, which a companion's and a form's stored hit points both hold.
  maxHitPoints: number;
  // The minimum of hit points that raised the maximum, when one did.
  hitPointFloor: { value: number; source: SheetSource } | null;
  attacksHidden: boolean;
  // The attacks show only as the one attack a reaction allows (Pact of the Chain).
  reactionAttackOnly: boolean;
  magicalAttacks: boolean;
  attacksPerAction: number;
  canCast: boolean;
  rules: SourcedCreatureRule[];
  // Ability checks without a skill, shaped like the sheet's: the modifier, and the proficiency bonus a rule adds.
  checks: Record<Ability, { bonus: number; bonuses: BonusPart[] }>;
  // Every save: a listed one's bonus, else the modifier.
  saveBonuses: Record<Ability, number>;
  initiative: number;
  // A number follows the owner's spell attack or save DC, which the owner lacks.
  noCasting: boolean;
}

function perAbility<T>(value: (ability: Ability) => T): Record<Ability, T> {
  return Object.fromEntries(ABILITIES.map((ability) => [ability, value(ability)])) as Record<Ability, T>;
}

// Each score at least the highest minimum a rule sets for it (SRD 5.1, Find Steed: "if your steed has an Intelligence
// of 5 or less, its Intelligence becomes 6").
function raisedScores(scores: Readonly<Record<Ability, number>>, rules: readonly SourcedCreatureRule[]): Record<Ability, number> {
  return perAbility((ability) =>
    rules.reduce((score, { rule }) => (rule.rule === 'minScore' && rule.ability === ability ? Math.max(score, rule.value) : score), scores[ability]),
  );
}

export function companionSheet(
  creature: CreatureData,
  ctx: CreatureTermContext,
  rules: readonly SourcedCreatureRule[],
  creatureType: CreatureType | null,
): CompanionSheet {
  const has = (name: AppliedCreatureRule['rule']) => rules.some(({ rule }) => rule.rule === name);
  const targets = new Set(rules.flatMap(({ rule }) => (rule.rule === 'proficiencyBonus' ? rule.to : [])));
  const resolve = (number: CreatureNumber) => resolveCreatureNumber(number, ctx);
  const bonusFor = (...anyOf: CreatureProficiencyTarget[]) => (anyOf.some((target) => targets.has(target)) ? ctx.proficiencyBonus : 0);
  const withBonus = (number: CreatureNumber, ...anyOf: CreatureProficiencyTarget[]) => resolve(number) + bonusFor(...anyOf);
  const { dice } = creature.hitPoints;
  const perceptionListed = creature.skills.some((skill) => skill.skill === 'perception');
  const scores = raisedScores(creature.scores, rules);
  const shift = (ability: Ability | null) => (ability === null ? 0 : abilityModifier(scores[ability]) - abilityModifier(creature.scores[ability]));
  const saves = targets.has('allSaves')
    ? ABILITIES.map((ability) => {
        const listed = creature.saves.find((save) => save.ability === ability);
        return { ability, bonus: (listed === undefined ? abilityModifier(scores[ability]) : resolve(listed.bonus) + shift(ability)) + ctx.proficiencyBonus };
      })
    : creature.saves.map((save) => ({ ...save, bonus: withBonus(save.bonus, 'saves') + shift(save.ability) }));
  const checkBonus = bonusFor('abilityChecks');
  const checkSource = rules.find(({ rule }) => rule.rule === 'proficiencyBonus' && rule.to.includes('abilityChecks'))?.source;
  const checkParts = checkSource === undefined ? [] : [{ source: checkSource, value: checkBonus }];
  const checks = perAbility((ability) => ({ bonus: abilityModifier(scores[ability]) + checkBonus, bonuses: checkParts }));
  const resolved: CreatureData = {
    ...creature,
    armorClass: { ...creature.armorClass, value: withBonus(creature.armorClass.value, 'armorClass') },
    hitPoints: { average: resolve(creature.hitPoints.average), dice: dice === null ? null : { ...dice, count: resolve(dice.count) } },
    scores,
    saves,
    skills: creature.skills.map((skill) => ({ ...skill, bonus: withBonus(skill.bonus, 'skills', 'abilityChecks') + shift(SKILL_ABILITY[skill.skill]) })),
    passivePerception: resolve(creature.passivePerception) + (perceptionListed ? bonusFor('skills', 'abilityChecks') : checkBonus) + shift('wis'),
    proficiencyBonus: resolve(creature.proficiencyBonus),
    attacks: creature.attacks.map((attack) => ({
      ...attack,
      toHit: withBonus(attack.toHit, 'attacks') + shift(attack.ability),
      // Flat damage ("1 piercing") adds no modifier.
      damage: attack.damage.map((part, index) => ({
        ...part,
        bonus: index === 0 ? withBonus(part.bonus, 'damage') + (part.dice === null ? 0 : shift(attack.ability)) : resolve(part.bonus),
      })),
    })),
  };
  const average = resolve(creature.hitPoints.average);
  const floor = rules.reduce<CompanionSheet['hitPointFloor']>(
    (best, { rule, source }) => (rule.rule === 'minHitPoints' && rule.value > (best?.value ?? average) ? { value: rule.value, source } : best),
    null,
  );
  const noAttacks = has('noAttacks');
  const reactionAttack = has('reactionAttack');
  return {
    creature: resolved,
    creatureType: creatureType ?? creature.creatureType,
    maxHitPoints: Math.min(CREATURE_LIMITS.hitPoints.max, Math.max(CREATURE_LIMITS.hitPoints.min, floor?.value ?? average)),
    hitPointFloor: floor,
    attacksHidden: noAttacks && !reactionAttack,
    reactionAttackOnly: noAttacks && reactionAttack,
    magicalAttacks: has('magicalAttacks'),
    attacksPerAction: Math.max(1, ...rules.map(({ rule }) => (rule.rule === 'attacksPerAction' ? rule.count : 1))),
    canCast: has('canCast'),
    rules: [...rules],
    checks,
    saveBonuses: perAbility((ability) => saves.find((save) => save.ability === ability)?.bonus ?? abilityModifier(scores[ability])),
    initiative: checks.dex.bonus,
    noCasting: ctx.spellcasting === null && creatureNumbers(creature).some(needsCasting),
  };
}
