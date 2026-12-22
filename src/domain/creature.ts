import type { Ability } from '@/rules/abilities';
import { CONDITIONS } from '@/rules/conditions';
import type { SkillId } from '@/rules/skills';
import type { OtherSpeedMode, SENSES, Value } from './effects';

export const CREATURE_SIZES = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'] as const;
export const CREATURE_TYPES = [
  'aberration',
  'beast',
  'celestial',
  'construct',
  'dragon',
  'elemental',
  'fey',
  'fiend',
  'giant',
  'humanoid',
  'monstrosity',
  'ooze',
  'plant',
  'undead',
] as const;
// A Value can't hold 1/4, so a challenge is one of these.
export const CHALLENGE_RATINGS = [
  '0',
  '1/8',
  '1/4',
  '1/2',
  '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15',
  '16', '17', '18', '19', '20', '21', '22', '23', '24', '25', '26', '27', '28', '29', '30',
] as const;
export const CREATURE_HIT_DICE = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20'] as const;
export const CREATURE_CONDITIONS = [...CONDITIONS, 'exhaustion'] as const;
export const CREATURE_ATTACK_TYPES = ['melee', 'ranged'] as const;
export const CREATURE_RESTS = ['short', 'long'] as const;
export const CREATURE_ACTION_TIMINGS = ['action', 'bonusAction', 'reaction'] as const;
// SRD 5.1 "Damage Types".
export const DAMAGE_TYPES = [
  'acid',
  'bludgeoning',
  'cold',
  'fire',
  'force',
  'lightning',
  'necrotic',
  'piercing',
  'poison',
  'psychic',
  'radiant',
  'slashing',
  'thunder',
] as const;
export const WEAPON_DAMAGE_TYPES = ['bludgeoning', 'piercing', 'slashing'] as const satisfies readonly DamageType[];
export const NONMAGICAL_KINDS = ['nonmagical', 'silvered', 'adamantine'] as const;
// How a 2014 stat block line goes on after its weapon types, as the SRD prints it.
export const NONMAGICAL_ENDINGS: Readonly<Record<NonmagicalKind, string>> = {
  nonmagical: ' from nonmagical attacks',
  silvered: " from nonmagical attacks that aren't silvered",
  adamantine: " from nonmagical attacks that aren't adamantine",
};
// What the owner adds to a number: `spellLevel` counts the levels a spell is cast at above `above` (0 for its whole
// level), `times` multiplies the term.
export const CREATURE_TERM_KINDS = ['proficiencyBonus', 'classLevel', 'spellAttack', 'spellDc', 'abilityModifier', 'spellLevel'] as const;
export const COMPANION_ROLES = ['familiar', 'companion', 'steed', 'summon'] as const;
// `saves` and `skills` add to the ones the stat block lists. `allSaves` gives a save for every ability, `abilityChecks`
// adds to every check: the listed skills, passive Perception and initiative (Primal Bond).
export const CREATURE_PROFICIENCY_TARGETS = ['armorClass', 'attacks', 'damage', 'saves', 'skills', 'allSaves', 'abilityChecks'] as const;
export const CREATURE_RULES = [
  'proficiencyBonus',
  'minHitPoints',
  'minScore',
  'magicalAttacks',
  'attacksPerAction',
  'noAttacks',
  'types',
  'widen',
  'canCast',
  'reactionAttack',
] as const;

export type CreatureSize = (typeof CREATURE_SIZES)[number];
export type CreatureType = (typeof CREATURE_TYPES)[number];
export type Challenge = (typeof CHALLENGE_RATINGS)[number];
export type CreatureHitDie = (typeof CREATURE_HIT_DICE)[number];
export type CreatureCondition = (typeof CREATURE_CONDITIONS)[number];
export type DamageType = (typeof DAMAGE_TYPES)[number];
export type WeaponDamageType = (typeof WEAPON_DAMAGE_TYPES)[number];
export type NonmagicalKind = (typeof NONMAGICAL_KINDS)[number];
export type CompanionRole = (typeof COMPANION_ROLES)[number];
export type CreatureProficiencyTarget = (typeof CREATURE_PROFICIENCY_TARGETS)[number];

export type CreatureTerm =
  | { kind: 'proficiencyBonus' | 'classLevel' | 'spellAttack' | 'spellDc'; times?: number }
  | { kind: 'abilityModifier'; ability: Ability; times?: number }
  | { kind: 'spellLevel'; above: number; times?: number };

// A printed number, or a base plus terms from the owner, for book companions and summons ("13 + PB").
export type CreatureNumber = number | { base: number; plus: CreatureTerm[] };

export interface CreatureDamage {
  // Null for flat damage ("1 piercing").
  dice: string | null;
  bonus: CreatureNumber;
  type: string;
}

// `toHit` as printed, `ability` the score it comes from, null when the owner's spell attack makes it. A melee attack
// has a reach (0 for a swarm's bite), a ranged one a range; `text` is the rest of the prose (targets, save riders).
export interface CreatureAttack {
  name: string;
  type: (typeof CREATURE_ATTACK_TYPES)[number];
  toHit: CreatureNumber;
  ability: Ability | null;
  reach: number | null;
  range: { normal: number; long: number | null } | null;
  damage: CreatureDamage[];
  text: string | null;
  // Left out of a pack file for none.
  uses: CreatureUses | null;
}

// "3/Day", "Recharge 5-6", or a number of uses back after a short or long rest.
export type CreatureUses =
  | { kind: 'perDay'; count: number }
  | { kind: 'recharge'; min: number }
  | { kind: 'rest'; count: number; rest: (typeof CREATURE_RESTS)[number] };

// Attacks are all actions in the stat blocks creatures use; another action can be a bonus action or a reaction.
export interface CreatureAction {
  name: string;
  text: string;
  uses: CreatureUses | null;
  timing: (typeof CREATURE_ACTION_TIMINGS)[number];
}

export interface CreatureTrait {
  name: string;
  text: string;
}

export type CreatureSpeed = { walk: number; hover?: true } & Partial<Record<OtherSpeedMode, number>>;

// The stat block of a creature entry. Saves and skills are the printed totals of the ones it lists. `swarm`: the size
// of each creature in a swarm.
export interface CreatureData {
  size: CreatureSize;
  creatureType: CreatureType;
  swarm: CreatureSize | null;
  // Null where the stat block prints none.
  alignment: string | null;
  armorClass: { value: CreatureNumber; note: string | null };
  hitPoints: { average: CreatureNumber; dice: { die: CreatureHitDie; count: CreatureNumber } | null };
  speed: CreatureSpeed;
  scores: Record<Ability, number>;
  saves: { ability: Ability; bonus: CreatureNumber }[];
  skills: { skill: SkillId; bonus: CreatureNumber }[];
  senses: { sense: (typeof SENSES)[number]; range: number }[];
  passivePerception: CreatureNumber;
  languages: string | null;
  challenge: Challenge | null;
  proficiencyBonus: CreatureNumber;
  vulnerabilities: string[];
  resistances: string[];
  immunities: string[];
  conditionImmunities: CreatureCondition[];
  traits: CreatureTrait[];
  attacks: CreatureAttack[];
  actions: CreatureAction[];
}

// The creatures a companion, a form or a summons can be: the `slugs`, and those of the `types` within the limits.
// `maxChallenge` by level, index 0 = level 1, the last value holding above it. `flyFrom` and `swimFrom`: creatures with
// that speed only from this level. `swarms: false`: no swarms.
export interface CreatureFilter {
  types?: CreatureType[];
  slugs?: string[];
  maxChallenge?: Challenge[];
  maxSize?: CreatureSize;
  flyFrom?: number;
  swimFrom?: number;
  swarms?: false;
}

// A spell's companion, named "<spell slug>#<id>" as an effect's companion is, with the rules the spell itself gives
// its creature (Find Familiar's other types and no attacks).
export interface Summons {
  id: string;
  role: CompanionRole;
  creatures: CreatureFilter;
  rules?: CreatureRule[];
}

// What a rule changes on the creature of a companion or a form. `widen` adds to its filter, `types` lets the owner
// pick one of these types in place of the creature's own (a familiar as a celestial, fey or fiend). `reactionAttack`
// lets a creature under `noAttacks` make one attack as a reaction (Pact of the Chain). `minScore` raises a lower score
// to `value` (Find Steed's Intelligence of 6).
export type CreatureRule =
  | { rule: 'proficiencyBonus'; to: CreatureProficiencyTarget[] }
  | { rule: 'minHitPoints'; value: Value }
  | { rule: 'minScore'; ability: Ability; value: number }
  | { rule: 'magicalAttacks' }
  | { rule: 'attacksPerAction'; count: number }
  | { rule: 'noAttacks' }
  | { rule: 'types'; types: CreatureType[] }
  | { rule: 'widen'; creatures: CreatureFilter }
  | { rule: 'canCast' }
  | { rule: 'reactionAttack' };
