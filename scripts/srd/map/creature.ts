import type {
  Challenge,
  CreatureAction,
  CreatureAttack,
  CreatureCondition,
  CreatureDamage,
  CreatureHitDie,
  CreatureSize,
  CreatureSpeed,
  CreatureTrait,
  CreatureType,
  CreatureUses,
} from '@/domain/creature';
import type { CreatureEntry, TextBlock } from '@/domain/pack';
import type { Ability } from '@/rules/abilities';
import type { SkillId } from '@/rules/skills';
import { OTHER_SPEED_MODES, SENSES } from '../../../src/domain/effects.ts';
import { abilityModifier } from '../../../src/rules/abilities.ts';
import { entryBase, sentenceCase } from '../common.ts';
import type { RawMonster, RawMonsterAction, RawMonsterTrait, RawMonsterUsage } from '../source.ts';
import { cleanText, toBlocks } from '../text.ts';

// SRD 5.1 page 143.
export const FIND_FAMILIAR_FORMS = [
  'bat',
  'cat',
  'crab',
  'frog',
  'hawk',
  'lizard',
  'octopus',
  'owl',
  'poisonous-snake',
  'quipper',
  'rat',
  'raven',
  'sea-horse',
  'spider',
  'weasel',
] as const;
// SRD 5.1 page 143, the forms the spell names.
export const FIND_STEED_FORMS = ['warhorse', 'pony', 'camel', 'elk', 'mastiff'] as const;
// SRD 5.1 page 47.
export const PACT_OF_THE_CHAIN_FORMS = ['imp', 'pseudodragon', 'quasit', 'sprite'] as const;
// Player's Handbook page 69, Circle of the Moon.
export const ELEMENTAL_WILD_SHAPE_FORMS = ['air-elemental', 'earth-elemental', 'fire-elemental', 'water-elemental'] as const;

// The 5e-bits monsters the SRD pack carries, by group, with the reason for each.
export const CREATURE_SELECTION: readonly { reason: string; types?: readonly string[]; slugs?: readonly string[] }[] = [
  { reason: 'Wild Shape, Beast Master companions and other beast forms', types: ['beast'] },
  { reason: 'Swarms of Tiny beasts, taken with the beasts', types: ['swarm of Tiny beasts'] },
  { reason: 'Elemental Wild Shape', slugs: ELEMENTAL_WILD_SHAPE_FORMS },
  { reason: 'The special forms of a Pact of the Chain familiar', slugs: PACT_OF_THE_CHAIN_FORMS },
  { reason: 'Find Familiar forms, all of them beasts', slugs: FIND_FAMILIAR_FORMS },
  { reason: 'Find Steed forms, all of them beasts', slugs: FIND_STEED_FORMS },
];

export function selectCreatures(raws: readonly RawMonster[]): RawMonster[] {
  const named = CREATURE_SELECTION.flatMap((group) => group.slugs ?? []);
  const missing = named.filter((slug) => !raws.some((raw) => raw.index === slug));
  if (missing.length > 0) {
    throw new Error(`Selected creatures missing from the source: ${missing.join(', ')}`);
  }
  return raws.filter((raw) =>
    CREATURE_SELECTION.some((group) => group.types?.includes(raw.type) === true || group.slugs?.includes(raw.index) === true),
  );
}

const FEET = /^(\d+) ft\.$/;
const DICE = /^([1-9]\d?)d(\d+)([+-]\d+)?$/;
const SWARM = /^swarm of (Tiny|Small|Medium) ([a-z]+)s$/;
const ATTACK =
  /^(Melee|Ranged) Weapon Attack: ([+-]\d+) to hit, (?:reach (\d+) ft\.|range (\d+)\/(\d+) ft\.), ([^.]+)\. Hit: ([\s\S]*)$/;
const DAMAGE_PART = /^(?:\d+ \((\d+d\d+)(?: ([+-]) (\d+))?\)|(\d+)) ([a-z]+) damage/;
const DEFAULT_TARGET = 'one target';

function fail(raw: RawMonster, problem: string): never {
  throw new Error(`Creature ${raw.index}: ${problem}`);
}

function feet(raw: RawMonster, value: string | number | boolean | undefined): number {
  const match = typeof value === 'string' ? FEET.exec(value) : null;
  return match === null ? fail(raw, `"${String(value)}" is not a distance in feet.`) : Number(match[1]);
}

function oneOf<T extends string>(raw: RawMonster, list: readonly T[], value: string, what: string): T {
  return list.find((each) => each === value) ?? fail(raw, `unknown ${what} "${value}".`);
}

// 5e-bits writes "30 ft.." at a sentence end and "form ." with a stray space.
function prose(text: string): string {
  return text
    .split('\n')
    .map((line) => cleanText(line).replaceAll('ft..', 'ft.').replace(/ (?=[.,])/g, ''))
    .filter((line) => line !== '')
    .join('\n');
}

function withFullStop(text: string): string {
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

// "swarm of Tiny beasts": a beast whose `swarm` is Tiny, the swarm itself of its own size.
function kindOf(raw: RawMonster): { creatureType: CreatureType; swarm: CreatureSize | null } {
  const swarm = SWARM.exec(raw.type);
  return swarm === null
    ? { creatureType: raw.type as CreatureType, swarm: null }
    : { creatureType: (swarm[2] ?? '') as CreatureType, swarm: (swarm[1] ?? '').toLowerCase() as CreatureSize };
}

function armorClassOf(raw: RawMonster): CreatureEntry['armorClass'] {
  const [armor, ...others] = raw.armor_class;
  if (armor === undefined || others.length > 0) {
    return fail(raw, 'needs exactly one armour class.');
  }
  switch (armor.type) {
    case 'dex':
      return { value: armor.value, note: null };
    case 'natural':
      return { value: armor.value, note: 'natural armor' };
    case 'armor':
      return { value: armor.value, note: (armor.armor ?? []).map((each) => each.name.toLowerCase()).join(', ') };
    default:
      return fail(raw, `unknown armour class type "${armor.type}".`);
  }
}

// The printed average and roll must be what the hit dice and Constitution give, since the stat block works them out.
function hitPointsOf(raw: RawMonster): CreatureEntry['hitPoints'] {
  const dice = DICE.exec(raw.hit_dice);
  const count = Number(dice?.[1]);
  const sides = Number(dice?.[2]);
  const bonus = count * abilityModifier(raw.constitution);
  const roll = bonus === 0 ? raw.hit_dice : `${raw.hit_dice}${bonus > 0 ? '+' : ''}${String(bonus)}`;
  const average = Math.floor((count * (sides + 1)) / 2) + bonus;
  if (dice === null || dice[3] !== undefined || roll !== raw.hit_points_roll || average !== raw.hit_points) {
    return fail(raw, `hit points ${String(raw.hit_points)} (${raw.hit_points_roll}) don't follow from ${raw.hit_dice}.`);
  }
  return { average, dice: { die: `d${String(sides)}` as CreatureHitDie, count } };
}

function speedOf(raw: RawMonster): CreatureSpeed {
  const speed: CreatureSpeed = { walk: raw.speed.walk === undefined ? 0 : feet(raw, raw.speed.walk) };
  for (const [mode, value] of Object.entries(raw.speed)) {
    if (mode === 'hover') {
      speed.hover = value === true ? true : fail(raw, 'hover is not true.');
    } else if (mode !== 'walk') {
      speed[oneOf(raw, OTHER_SPEED_MODES, mode, 'speed')] = feet(raw, value);
    }
  }
  return speed;
}

function skillsOf(raw: RawMonster): CreatureEntry['skills'] {
  return raw.proficiencies.map(({ value, proficiency }) => {
    const skill = proficiency.index.startsWith('skill-')
      ? (proficiency.index.slice('skill-'.length) as SkillId)
      : fail(raw, `unmapped proficiency "${proficiency.index}".`);
    return { skill, bonus: value };
  });
}

function sensesOf(raw: RawMonster): Pick<CreatureEntry, 'senses' | 'passivePerception'> {
  const { passive_perception: passive, ...ranges } = raw.senses;
  return {
    senses: Object.entries(ranges).map(([sense, range]) => ({
      sense: oneOf(raw, SENSES, sense, 'sense'),
      range: feet(raw, range),
    })),
    passivePerception: typeof passive === 'number' ? passive : fail(raw, 'has no passive Perception.'),
  };
}

function challengeOf(raw: RawMonster): Challenge {
  const fractions: Record<number, string | undefined> = { 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' };
  return (fractions[raw.challenge_rating] ?? String(raw.challenge_rating)) as Challenge;
}

function restsOf(raw: RawMonster, usage: RawMonsterUsage): 'short' | 'long' {
  const rests = usage.rest_types?.join(',');
  return rests === 'short,long' ? 'short' : rests === 'long' ? 'long' : fail(raw, `unknown rests "${String(rests)}".`);
}

function usesOf(raw: RawMonster, usage: RawMonsterUsage | undefined): CreatureUses | null {
  if (usage === undefined) {
    return null;
  }
  switch (usage.type) {
    case 'recharge on roll':
      return usage.dice === '1d6' && usage.min_value !== undefined
        ? { kind: 'recharge', min: usage.min_value }
        : fail(raw, `unknown recharge ${JSON.stringify(usage)}.`);
    case 'per day':
      return usage.times === undefined ? fail(raw, 'per day without a count.') : { kind: 'perDay', count: usage.times };
    case 'recharge after rest':
      return { kind: 'rest', count: 1, rest: restsOf(raw, usage) };
    default:
      return fail(raw, `unknown usage "${usage.type}".`);
  }
}

// Traits have no uses, so a trait's recharge stays in its name as SRD 5.1 prints it.
function mapTrait(raw: RawMonster, trait: RawMonsterTrait): CreatureTrait {
  if (trait.spellcasting !== undefined) {
    return fail(raw, `spellcasting trait "${trait.name}" is not mapped.`);
  }
  const uses = usesOf(raw, trait.usage);
  if (uses !== null && uses.kind !== 'rest') {
    return fail(raw, `trait "${trait.name}" has uses a name can't hold.`);
  }
  const name =
    uses === null
      ? trait.name
      : `${trait.name} (Recharges after a ${uses.rest === 'short' ? 'Short or Long Rest' : 'Long Rest'})`;
  return { name, text: prose(trait.desc) };
}

function damageOf(raw: RawMonster, action: RawMonsterAction, hit: string): { damage: CreatureDamage[]; rest: string } {
  const damage: { dice: string | null; bonus: number; type: string }[] = [];
  let rest = hit;
  for (let part = DAMAGE_PART.exec(rest); part !== null; part = DAMAGE_PART.exec(rest)) {
    const [text, dice, sign = '+', bonus = '0', flat, type = ''] = part;
    damage.push(dice === undefined ? { dice: null, bonus: Number(flat), type } : { dice, bonus: Number(`${sign}${bonus}`), type });
    rest = rest.slice(text.length).replace(/^ plus /, '');
  }
  const printed = damage.map(({ dice, bonus, type }) =>
    dice === null ? `${String(bonus)} ${type}` : `${dice}${bonus === 0 ? '' : `${bonus > 0 ? '+' : ''}${String(bonus)}`} ${type}`,
  );
  const listed = (action.damage ?? []).map((part) => `${part.damage_dice ?? '?'} ${part.damage_type?.index ?? '?'}`);
  if (printed.join(';') !== listed.join(';')) {
    return fail(raw, `"${action.name}" prints ${printed.join(' + ')} but lists ${listed.join(' + ')}.`);
  }
  return { damage, rest };
}

// What follows the damage, as sentences: ", and the target is grappled" becomes "The target is grappled", a swarm's
// ", or 2 (1d4) piercing damage if ..." becomes "2 (1d4) piercing damage instead if ...".
function afterDamage(rest: string): string {
  const otherwise = /^, or (.+? damage) if ([\s\S]*)$/.exec(rest);
  if (otherwise !== null) {
    return `${otherwise[1] ?? ''} instead if ${otherwise[2] ?? ''}`;
  }
  const joined = /^, (?:and )?([\s\S]*)$/.exec(rest);
  return joined === null ? rest.replace(/^\.\s*/, '') : sentenceCase(joined[1] ?? '');
}

// The ability whose modifier and proficiency bonus give the printed to-hit, else the one the damage adds, else the
// higher; a few SRD beasts print a to-hit that neither gives.
function attackAbility(raw: RawMonster, toHit: number, damage: readonly CreatureDamage[], ranged: boolean): Ability {
  const first = damage[0];
  const damageBonus = first === undefined || first.dice === null ? null : first.bonus;
  const rank = (score: number) => {
    const modifier = abilityModifier(score);
    return [(modifier + raw.proficiency_bonus === toHit ? 2 : 0) + (modifier === damageBonus ? 1 : 0), modifier] as const;
  };
  const [strScore, strModifier] = rank(raw.strength);
  const [dexScore, dexModifier] = rank(raw.dexterity);
  if (strScore !== dexScore) {
    return strScore > dexScore ? 'str' : 'dex';
  }
  if (strModifier !== dexModifier) {
    return strModifier > dexModifier ? 'str' : 'dex';
  }
  return ranged ? 'dex' : 'str';
}

function mapAttack(raw: RawMonster, action: RawMonsterAction, match: RegExpExecArray): CreatureAttack {
  const [, kind, toHitText, reach, normal, long, target = '', hit = ''] = match;
  const toHit = Number(toHitText);
  if (toHit !== action.attack_bonus) {
    return fail(raw, `"${action.name}" prints ${String(toHitText)} to hit but lists ${String(action.attack_bonus)}.`);
  }
  const ranged = kind === 'Ranged';
  const { damage, rest } = damageOf(raw, action, hit);
  const text = [target === DEFAULT_TARGET ? '' : `Target: ${target}.`, afterDamage(rest)]
    .filter((part) => part.trim() !== '')
    .join(' ');
  const cleaned = text === '' ? '' : withFullStop(prose(text));
  return {
    name: action.name,
    type: ranged ? 'ranged' : 'melee',
    toHit,
    ability: attackAbility(raw, toHit, damage, ranged),
    reach: ranged ? null : Number(reach),
    range: ranged ? { normal: Number(normal), long: Number(long) } : null,
    damage,
    text: cleaned === '' ? null : cleaned,
    uses: usesOf(raw, action.usage),
  };
}

function actionsOf(raw: RawMonster): Pick<CreatureEntry, 'attacks' | 'actions'> {
  const attacks: CreatureAttack[] = [];
  const actions: CreatureAction[] = [];
  for (const action of raw.actions ?? []) {
    if (/Spell Attack:|Melee or Ranged/.test(action.desc)) {
      return fail(raw, `"${action.name}" is an attack the mapper doesn't split yet.`);
    }
    const match = ATTACK.exec(action.desc);
    if (match !== null) {
      attacks.push(mapAttack(raw, action, match));
    } else {
      // None of the selected stat blocks has a bonus action, and reactions fail in mapCreature.
      actions.push({ name: action.name, text: prose(action.desc), uses: usesOf(raw, action.usage), timing: 'action' });
    }
  }
  return { attacks, actions };
}

// 5e-bits keeps a subtype apart ("devil"); the creature has only a type, so the subtype goes into the text.
function textOf(raw: RawMonster, creatureType: CreatureType): TextBlock[] {
  const subtype: TextBlock[] =
    raw.subtype === undefined
      ? []
      : [{ kind: 'paragraph', lead: 'Type.', text: `${sentenceCase(creatureType)} (${raw.subtype}).` }];
  return [...subtype, ...toBlocks(raw.desc === undefined ? [] : raw.desc.split('\n'))];
}

export function mapCreature(raw: RawMonster): CreatureEntry {
  if ((raw.reactions?.length ?? 0) > 0 || (raw.legendary_actions?.length ?? 0) > 0 || raw.forms !== undefined) {
    return fail(raw, 'reactions, legendary actions and forms are not mapped.');
  }
  const { creatureType, swarm } = kindOf(raw);
  return {
    ...entryBase('creature', raw.index, raw.name, [], textOf(raw, creatureType)),
    size: raw.size.toLowerCase() as CreatureSize,
    creatureType,
    swarm,
    alignment: raw.alignment,
    armorClass: armorClassOf(raw),
    hitPoints: hitPointsOf(raw),
    speed: speedOf(raw),
    scores: {
      str: raw.strength,
      dex: raw.dexterity,
      con: raw.constitution,
      int: raw.intelligence,
      wis: raw.wisdom,
      cha: raw.charisma,
    },
    saves: [],
    skills: skillsOf(raw),
    ...sensesOf(raw),
    languages: raw.languages === '' ? null : raw.languages,
    challenge: challengeOf(raw),
    proficiencyBonus: raw.proficiency_bonus,
    vulnerabilities: raw.damage_vulnerabilities,
    resistances: raw.damage_resistances,
    immunities: raw.damage_immunities,
    conditionImmunities: raw.condition_immunities.map((condition) => condition.index as CreatureCondition),
    traits: (raw.special_abilities ?? []).map((trait) => mapTrait(raw, trait)),
    ...actionsOf(raw),
  };
}
