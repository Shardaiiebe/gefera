import type { MarkerTarget } from './advantages';
import type { Attack } from './attacks';
import type { CriticalDice } from './derive';
import { advantageApplies, diceText, withBy, type DiceGroup, type RollLabel, type RollMode, type RollOutcome, type RollPart } from './dice';
import { d20Parts } from './rollPlans';

export const GRIPS = ['one', 'two'] as const;
export type Grip = (typeof GRIPS)[number];

export interface CriticalExtra {
  name: string;
  dice: DiceGroup;
}

// A way to deal the attack's damage: the only one (`grip` null), or a versatile weapon in one hand or two. The first
// part is the weapon's; `extras` are the dice a critical adds to it.
export interface DamageOption {
  grip: Grip | null;
  parts: RollPart[];
  extras: CriticalExtra[];
}

// Damage with dice to roll, a fixed amount (a plain unarmed strike's 1 + Strength), text the app doesn't roll, or none
// (a net).
export type AttackDamagePlan =
  | { kind: 'rolled'; options: DamageOption[] }
  | { kind: 'fixed'; amount: number; type: string }
  | { kind: 'text'; text: string }
  | null;

export interface AttackPlan {
  toHit: number;
  damage: AttackDamagePlan;
}

// What an attack's Roll button opens: the plan, its title, the markers it takes (none for a companion or an ally), and
// the attacker's critical range.
export interface AttackRollRequest {
  name: string;
  title: string;
  plan: AttackPlan;
  target: MarkerTarget | null;
  criticalRange: number;
}

// Dice with a number added ("1d8", "1" or none for a plain unarmed strike), never below 0 as a fixed amount.
function damageOf(dice: string | null, modifier: number, type: string): AttackDamagePlan {
  const parsed = dice === null ? { dice: [], flat: 0 } : diceText(dice);
  if (parsed === null) {
    return null;
  }
  const total = parsed.flat + modifier;
  return parsed.dice.length === 0
    ? { kind: 'fixed', amount: Math.max(0, total), type }
    : { kind: 'rolled', options: [{ grip: null, parts: [{ spec: { dice: parsed.dice, modifier: total, mode: 'none' }, type }], extras: [] }] };
}

function damagePlan({ damage, mode }: Attack): AttackDamagePlan {
  if (damage === null) {
    return null;
  }
  const main = damageOf(damage.dice, damage.modifier, damage.type);
  // SRD 5.1, Weapon Properties, Versatile: the larger die is for "two hands to make a melee attack", so a thrown
  // weapon has no grip.
  if (main?.kind !== 'rolled' || damage.versatile === null || mode !== 'melee') {
    return main;
  }
  const twoHands = damageOf(damage.versatile.dice, damage.versatile.modifier, damage.type);
  if (twoHands?.kind !== 'rolled') {
    return main;
  }
  return {
    kind: 'rolled',
    options: [...main.options.map((option) => ({ ...option, grip: 'one' as const })), ...twoHands.options.map((option) => ({ ...option, grip: 'two' as const }))],
  };
}

// The attack roll with the to-hit the sheet shows, and the damage it deals with the extra dice of a critical.
export function attackPlan(attack: Attack, criticalDice: readonly CriticalDice[]): AttackPlan {
  const damage = damagePlan(attack);
  return {
    toHit: attack.toHit,
    damage:
      damage?.kind === 'rolled'
        ? { kind: 'rolled', options: damage.options.map((option) => ({ ...option, extras: criticalExtras(attack, option.parts, criticalDice) })) }
        : damage,
  };
}

export function attackParts(plan: AttackPlan, mode: RollMode): RollPart[] {
  return d20Parts(plan.toHit, mode);
}

// A weapon attack's markers: those on any attack, on a scope the attack matched, and `thisItem` of its own item. A
// thrown attack is a ranged weapon attack for its markers, though ranged bonuses (Archery) leave it out.
export function attackTarget(attack: Pick<Attack, 'mode' | 'scopes' | 'itemId'>): MarkerTarget {
  return { on: 'attack', weapon: { scopes: attack.mode === 'thrown' ? ['ranged'] : attack.scopes, itemId: attack.itemId } };
}

// A critical hit when the kept d20 shows `range` or more: the sheet's critical range, 20 without Improved Critical.
export function isCriticalHit(outcome: RollOutcome, range: number): boolean {
  const [part] = outcome.parts;
  if (outcome.parts.length !== 1 || part === undefined || !advantageApplies(part.result.spec)) {
    return false;
  }
  const kept = part.result.dice.find((die) => die.kept);
  return kept !== undefined && kept.value >= range;
}

export function attackLabel(name: string, outcome: RollOutcome, range: number, by: string | null): RollLabel {
  return withBy({ kind: 'attack', name, copy: null, ...(isCriticalHit(outcome, range) ? { critical: true as const } : {}) }, by);
}

// Brutal Critical says "a melee attack", Savage Attacks "a melee weapon attack", both with the weapon's damage die: a
// melee weapon or natural weapon with dice, never a thrown or ranged attack. An unarmed strike is made "instead of
// using a weapon" (SRD 5.1 p. 95), so it has no weapon damage die, nor has a natural weapon that makes unarmed strikes.
export function criticalExtras(attack: Attack, parts: readonly RollPart[], dice: readonly CriticalDice[]): CriticalExtra[] {
  const unarmed = attack.source.kind === 'unarmed' || (attack.source.kind === 'natural' && attack.source.unarmed);
  return attack.mode !== 'melee' || unarmed ? [] : weaponDieExtras(parts, dice);
}

// The weapon's damage die is the first part's first die: none when that part is flat.
export function weaponDieExtras(parts: readonly RollPart[], dice: readonly CriticalDice[]): CriticalExtra[] {
  const [die] = parts[0]?.spec.dice ?? [];
  return die === undefined ? [] : dice.map(({ count, source }) => ({ name: source.name, dice: { sides: die.sides, count } }));
}

// The damage roll: the option's parts, the weapon's with the extra dice a critical adds.
export function damageParts(option: DamageOption): RollPart[] {
  const [first, ...rest] = option.parts;
  return first === undefined || option.extras.length === 0 ? option.parts : [{ ...first, criticalDice: option.extras.map((extra) => extra.dice) }, ...rest];
}
