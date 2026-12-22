import type { AllyAttack } from '@/domain/ally';
import type { CreatureAttack, CreatureDamage } from '@/domain/creature';
import { SPELL_ATTACK_TARGET, type MarkerTarget } from './advantages';
import { weaponDieExtras, type AttackDamagePlan, type AttackPlan, type AttackRollRequest } from './attackRolls';
import type { AttackScope } from './attacks';
import { plainNumber } from './creatureNumbers';
import type { CriticalDice } from './derive';
import { DICE, diceText, type DiceGroup, type RollPart } from './dice';

// A creature scores a critical hit on a natural 20 only, and adds no dice to it.
export const CREATURE_CRITICAL_RANGE = 20;

const LIMITS = { count: { min: 1, max: 99 }, number: 999 } as const;

function creaturePart({ dice, bonus, type }: CreatureDamage): RollPart | null {
  const modifier = plainNumber(bonus);
  if (dice === null) {
    return { spec: { dice: [], modifier, mode: 'none' }, type };
  }
  const parsed = diceText(dice);
  return parsed === null ? null : { spec: { dice: parsed.dice, modifier: modifier + parsed.flat, mode: 'none' }, type };
}

// Rolled when every part reads and one has dice; else the text, as damage without dice ("1 piercing") isn't rolled.
function rolledOr(parts: readonly (RollPart | null)[], text: string): AttackDamagePlan {
  const read = parts.filter((part) => part !== null);
  return read.length === parts.length && read.some((part) => part.spec.dice.length > 0)
    ? { kind: 'rolled', options: [{ grip: null, parts: read, extras: [] }] }
    : { kind: 'text', text };
}

// A resolved stat block attack (companionSheet), its damage as the page shows it. A critical doubles every part's
// dice (SRD 5.1, Critical Hits).
export function creatureAttackPlan(attack: CreatureAttack, damageText: string): AttackPlan {
  return {
    toHit: plainNumber(attack.toHit),
    damage: attack.damage.length === 0 ? null : rolledOr(attack.damage.map(creaturePart), damageText),
  };
}

// The markers on a form's attack. A stat block attack with an ability is a natural weapon attack, held in no hand and
// made with no item; one the owner's spell attack makes is a spell attack.
export function formAttackTarget({ type, ability }: Pick<CreatureAttack, 'type' | 'ability'>): MarkerTarget {
  if (ability === null) {
    return SPELL_ATTACK_TARGET;
  }
  const melee: AttackScope[] = ability === 'str' ? ['melee', 'strengthMelee'] : ['melee'];
  return { on: 'attack', weapon: { scopes: type === 'melee' ? melee : ['ranged'], itemId: null } };
}

// SRD 5.1, Druid, Wild Shape: "You retain the benefit of any features from your class, race, or other source", so the
// character's own form attacks with the character's critical range (a weapon attack's, as Improved Critical's), the
// critical dice of a melee weapon attack (Brutal Critical, Savage Attacks) and the markers. A spell attack keeps 20.
export function formAttackRoll(
  attack: CreatureAttack,
  damageText: string,
  critical: { criticalRange: number; criticalDice: readonly CriticalDice[] },
): Pick<AttackRollRequest, 'plan' | 'target' | 'criticalRange'> {
  const plan = creatureAttackPlan(attack, damageText);
  const weapon = attack.ability !== null;
  const damage: AttackDamagePlan =
    plan.damage?.kind === 'rolled' && weapon && attack.type === 'melee'
      ? { kind: 'rolled', options: plan.damage.options.map((option) => ({ ...option, extras: weaponDieExtras(option.parts, critical.criticalDice) })) }
      : plan.damage;
  return {
    plan: { ...plan, damage },
    target: formAttackTarget(attack),
    criticalRange: weapon ? critical.criticalRange : CREATURE_CRITICAL_RANGE,
  };
}

export function allyAttackPlan(attack: AllyAttack): AttackPlan | null {
  if (attack.toHit === null) {
    return null;
  }
  if (attack.damage === '') {
    return { toHit: attack.toHit, damage: null };
  }
  const parts = damageTextParts(attack.damage);
  return {
    toHit: attack.toHit,
    damage: parts === null ? { kind: 'text', text: attack.damage } : { kind: 'rolled', options: [{ grip: null, parts, extras: [] }] },
  };
}

const TOKEN = /\d*d\d+|\d+|[a-z]+|\S/gi;
const DIE = /^(\d*)d(\d+)$/i;
const NUMBER = /^\d+$/;
const WORD = /^[a-z]+$/i;

function numberOf(token: string | undefined): number | null {
  if (token === undefined || !NUMBER.test(token)) {
    return null;
  }
  const value = Number(token);
  return value <= LIMITS.number ? value : null;
}

function dieOf(token: string | undefined): DiceGroup | null {
  const match = token === undefined ? null : DIE.exec(token);
  if (match === null) {
    return null;
  }
  const [, count = '', sides = ''] = match;
  const group = { count: count === '' ? 1 : Number(count), sides: Number(sides) };
  const fits = group.count >= LIMITS.count.min && group.count <= LIMITS.count.max && DICE.some((die) => die === group.sides);
  return fits ? group : null;
}

function withGroup(dice: readonly DiceGroup[], group: DiceGroup): DiceGroup[] {
  const same = dice.find((each) => each.sides === group.sides);
  const others = dice.filter((each) => each !== same);
  return [...others, { sides: group.sides, count: group.count + (same?.count ?? 0) }].sort((a, b) => a.sides - b.sides);
}

const isPlus = (token: string | undefined) => token?.toLowerCase() === 'plus';
const isDamage = (token: string | undefined) => token?.toLowerCase() === 'damage';

// Free damage text as dice: "1d6 + 3 piercing", "1d8 + 2 piercing plus 2d6 poison", the stat block's "7 (2d4 + 2)
// piercing damage" rolling the bracket. Prose after the first full stop is left out. Null when it doesn't read, or has no
// die. One part without a type gets an empty one, so it never rolls below 0; several parts each need theirs.
export function damageTextParts(text: string): RollPart[] | null {
  const [head = ''] = text.split('.');
  const tokens = head.match(TOKEN) ?? [];
  let at = 0;

  function expression(): RollPart['spec'] | null {
    let dice: DiceGroup[] = [];
    let modifier = 0;
    let sign = 1;
    for (;;) {
      const token = tokens[at];
      const group = dieOf(token);
      const number = numberOf(token);
      if (group !== null && sign > 0) {
        dice = withGroup(dice, group);
      } else if (number !== null) {
        modifier += sign * number;
      } else {
        return null;
      }
      at += 1;
      const operator = tokens[at];
      if (operator !== '+' && operator !== '-') {
        return { dice, modifier, mode: 'none' };
      }
      sign = operator === '+' ? 1 : -1;
      at += 1;
    }
  }

  function part(): RollPart | null {
    const bracketed = numberOf(tokens[at]) !== null && tokens[at + 1] === '(';
    if (bracketed) {
      at += 2;
    }
    const spec = expression();
    if (spec === null || (bracketed && tokens[at] !== ')')) {
      return null;
    }
    if (bracketed) {
      at += 1;
    }
    const type = tokens[at];
    if (type === undefined || !WORD.test(type) || isPlus(type)) {
      return { spec, type: null };
    }
    at += isDamage(tokens[at + 1]) ? 2 : 1;
    return { spec, type };
  }

  const parts: RollPart[] = [];
  for (;;) {
    const next = part();
    if (next === null) {
      return null;
    }
    parts.push(next);
    if (!isPlus(tokens[at])) {
      break;
    }
    at += 1;
  }
  const [only] = parts;
  if (at < tokens.length || only === undefined || !parts.some((each) => each.spec.dice.length > 0)) {
    return null;
  }
  if (parts.length === 1) {
    return [{ ...only, type: only.type ?? '' }];
  }
  return parts.every((each) => each.type !== null) ? parts : null;
}
