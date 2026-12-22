import type { Challenge, CreatureData, CreatureNumber, CreatureTerm } from '@/domain/creature';
import type { Ability } from './abilities';

// What the owner adds to a creature's numbers. `level` is the grant's level: the class level of a class or subclass
// source, else the character level. `castLevel` is the level a summons is cast at.
export interface CreatureTermContext {
  proficiencyBonus: number;
  abilityModifiers: Record<Ability, number>;
  level: number;
  spellcasting: { attack: number; dc: number } | null;
  castLevel: number | null;
}

function termValue(term: CreatureTerm, ctx: CreatureTermContext): number {
  switch (term.kind) {
    case 'proficiencyBonus':
      return ctx.proficiencyBonus;
    case 'classLevel':
      return ctx.level;
    case 'spellAttack':
      return ctx.spellcasting?.attack ?? 0;
    case 'spellDc':
      return ctx.spellcasting?.dc ?? 0;
    case 'abilityModifier':
      return ctx.abilityModifiers[term.ability];
    case 'spellLevel':
      return Math.max(0, (ctx.castLevel ?? 0) - term.above);
  }
}

export function resolveCreatureNumber(number: CreatureNumber, ctx: CreatureTermContext): number {
  if (typeof number === 'number') {
    return number;
  }
  return number.plus.reduce((sum, term) => sum + termValue(term, ctx) * (term.times ?? 1), number.base);
}

// The companion sheet resolves every number, so the base of one that still has terms never shows.
export function plainNumber(number: CreatureNumber): number {
  return typeof number === 'number' ? number : number.base;
}

// Whether a number follows the owner's spell attack or save DC.
export function needsCasting(number: CreatureNumber): boolean {
  return typeof number !== 'number' && number.plus.some((term) => term.kind === 'spellAttack' || term.kind === 'spellDc');
}

export function followsSpellLevel(creature: CreatureData): boolean {
  return creatureNumbers(creature).some((number) => typeof number !== 'number' && number.plus.some((term) => term.kind === 'spellLevel'));
}

// Every number of a stat block the owner can add to.
export function creatureNumbers(creature: CreatureData): CreatureNumber[] {
  return [
    creature.armorClass.value,
    creature.hitPoints.average,
    ...(creature.hitPoints.dice === null ? [] : [creature.hitPoints.dice.count]),
    ...creature.saves.map((save) => save.bonus),
    ...creature.skills.map((skill) => skill.bonus),
    creature.passivePerception,
    creature.proficiencyBonus,
    ...creature.attacks.flatMap((attack) => [attack.toHit, ...attack.damage.map((part) => part.bonus)]),
  ];
}

// 2 up to challenge 4, then 1 more every 4 ratings, to 9 at 29 and 30.
export function challengeProficiencyBonus(challenge: Challenge): number {
  const rating = challenge.includes('/') ? 0 : Number(challenge);
  return Math.max(2, Math.ceil(rating / 4) + 1);
}
