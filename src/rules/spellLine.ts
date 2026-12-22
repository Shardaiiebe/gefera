import type { ActionType } from '@/domain/effects';
import type { SPELL_COUNT_NOUNS, SPELL_HEAL_KINDS, SpellEntry, SpellHeal } from '@/domain/pack';
import { SPELL_LEVELS } from '@/domain/play';
import type { Ability } from './abilities';
import type { Condition } from './conditions';
import { parseSpellDice, type SpellDamagePart } from './spellDamage';

export type SpellCountNoun = (typeof SPELL_COUNT_NOUNS)[number];
export type SpellHealKind = (typeof SPELL_HEAL_KINDS)[number];

export type SpellLineData = Pick<SpellEntry, 'level' | 'attack' | 'save' | 'damage' | 'count' | 'conditions' | 'heal'>;

// The numbers a spell's line is read with: the spellcasting line it is cast with, the character level for a cantrip,
// the bonuses to its damage and the damage types its caster's spells ignore resistance to (Elemental Adept).
// `bonus.each` goes on each beam, dart or ray (Agonizing Blast: "the damage it deals on a hit"), `bonus.once` on one
// damage roll (Empowered Evocation). `baseLevel` is the level it is cast at without a choice (`baseCastLevel`), and
// `higherSlots` whether a higher slot can cast it (`takesHigherSlots`). `healBonus` goes on the hit points it restores,
// `perLevel` times the level it is cast at (Disciple of Life), and `maxHealDice` counts their dice at the highest
// (Supreme Healing).
export interface SpellLineContext {
  attack: number;
  dc: number;
  modifier: number;
  characterLevel: number;
  bonus: { each: number; once: number };
  adeptTypes: readonly string[];
  baseLevel: number;
  higherSlots: boolean;
  healBonus: { flat: number; perLevel: number };
  maxHealDice: boolean;
}

export interface SpellHealAt {
  kind: SpellHealKind;
  dice: string | null;
  modifier: number;
}

// `hitDamage` lands with the attack (or alone), `insteadDamage` on a weapon hit in place of the weapon's, `anotherDamage`
// on a second creature and `saveDamage` with the save. `bonusToOne` is a one-roll bonus that can't go on each of
// several beams, darts or rays.
export interface SpellLineAt {
  attack: { kind: 'spell'; toHit: number } | { kind: 'weapon' } | null;
  count: { noun: SpellCountNoun; amount: number } | null;
  hitDamage: SpellDamagePart[];
  insteadDamage: SpellDamagePart[];
  anotherDamage: SpellDamagePart[];
  save: { dc: number; ability: Ability; half: boolean } | null;
  saveDamage: SpellDamagePart[];
  bonusToOne: number;
  conditions: Condition[];
  heal: SpellHealAt | null;
  ignoresResistance: { kind: 'all' } | { kind: 'some'; types: string[] } | null;
}

// A held spell that can be cast now, as an Actions tab row, with its line at its base level, null when that is empty.
export interface SpellLine {
  id: string;
  name: string;
  level: number;
  type: ActionType;
  line: SpellLineAt | null;
  growth: SlotGrowth[];
}

export type SlotGrowth =
  | { kind: 'damage'; dice: string | null; flat: number; type: string | null; every: number }
  | { kind: 'heal'; dice: string | null; flat: number; every: number }
  | { kind: 'count'; noun: SpellCountNoun; amount: number; every: number };

// The table's value at the highest level at or below `level`.
export function levelValue<T>(table: Readonly<Record<number, T>>, level: number): T | null {
  let found: T | null = null;
  let at = 0;
  for (const [key, value] of Object.entries(table)) {
    const keyLevel = Number(key);
    if (keyLevel <= level && keyLevel > at) {
      at = keyLevel;
      found = value;
    }
  }
  return found;
}

// Pact Magic: SRD 5.1, Warlock, "all of your spell slots are the same level"; Mystic Arcanum's 6th to 9th level spells
// stay above the pact slots, which reach 5th at most. A source without slots casts at its fixed level (Infernal
// Legacy's hellish rebuke "as a 2nd-level spell"), else at the spell's own.
export type CastBy = { kind: 'slots' } | { kind: 'pact'; slotLevel: number } | { kind: 'slotless'; castLevel: number | null };

export function baseCastLevel(spellLevel: number, by: CastBy): number {
  if (spellLevel === 0) {
    return 0;
  }
  if (by.kind === 'pact') {
    return Math.max(spellLevel, by.slotLevel);
  }
  return by.kind === 'slotless' ? Math.max(spellLevel, by.castLevel ?? spellLevel) : spellLevel;
}

// A Mystic Arcanum spell is above every pact slot. A spell from outside the classes takes the character's slots unless
// its source fixes the level (Shadow Touched lets its spells use the character's slots, Tasha's p. 80; Infernal
// Legacy's hellish rebuke "as a 2nd-level spell").
export function takesHigherSlots(spellLevel: number, by: CastBy, hasSlots: boolean): boolean {
  if (by.kind === 'pact') {
    return spellLevel <= by.slotLevel;
  }
  return by.kind === 'slots' || (by.castLevel === null && hasSlots);
}

function diceOf(text: string): { count: number; die: string | null; flat: number } {
  const { dice, flat } = parseSpellDice(text);
  if (dice === null) {
    return { count: 0, die: null, flat };
  }
  const [count = '0', die = ''] = dice.split('d');
  return { count: Number(count), die, flat };
}

// The rows of a table by level, a row that repeats the one before it left out (spiritual weapon's 1d8 at 2nd and 3rd).
function changes<T>(table: Readonly<Record<number, T>>): { level: number; value: T }[] {
  const rows = Object.entries(table)
    .map(([key, value]) => ({ level: Number(key), value }))
    .sort((a, b) => a.level - b.level);
  return rows.filter((row, index) => index === 0 || rows[index - 1]?.value !== row.value);
}

// The same step every one or two slot levels; any other shape has no growth.
function steps<T, S>(table: Readonly<Record<number, T>>, step: (from: T, to: T) => S | null, same: (a: S, b: S) => boolean): { step: S; every: number } | null {
  const rows = changes(table);
  let found: { step: S; every: number } | null = null;
  for (const [index, row] of rows.entries()) {
    const before = rows[index - 1];
    if (before === undefined) {
      continue;
    }
    const each = step(before.value, row.value);
    const every = row.level - before.level;
    if (each === null || every > 2 || (found !== null && (found.every !== every || !same(found.step, each)))) {
      return null;
    }
    found ??= { step: each, every };
  }
  return found;
}

type DiceStep = { dice: string | null; flat: number };

function diceStep(from: string, to: string): DiceStep | null {
  const a = diceOf(from);
  const b = diceOf(to);
  const die = b.die ?? a.die;
  const count = b.count - a.count;
  const flat = b.flat - a.flat;
  if ((a.die !== null && b.die !== null && a.die !== b.die) || count < 0 || flat < 0 || count + flat === 0 || (count > 0 && die === null)) {
    return null;
  }
  return { dice: count === 0 ? null : `${String(count)}d${die ?? ''}`, flat };
}

const sameDiceStep = (a: DiceStep, b: DiceStep) => a.dice === b.dice && a.flat === b.flat;

type DamageGrowth = Extract<SlotGrowth, { kind: 'damage' }>;

const sameDamageGrowth = (a: DamageGrowth, b: DamageGrowth) => sameDiceStep(a, b) && a.type === b.type && a.every === b.every;

type HealNumbers = Pick<SpellLineContext, 'healBonus' | 'maxHealDice'>;

// "2d8" at its highest is 16.
function highest(dice: string): number {
  const { count, die } = diceOf(dice);
  return count * Number(die);
}

// SRD 5.1, Life Domain: Disciple of Life adds 2 + the spell's level to the hit points a spell restores, and Supreme
// Healing uses the highest number of each die.
function healAt(heal: SpellHeal, level: number, context: HealNumbers & Pick<SpellLineContext, 'modifier'>): SpellHealAt | null {
  const text = levelValue(heal.atSlotLevel, level);
  if (text === null) {
    return null;
  }
  const { dice, flat } = parseSpellDice(text);
  const modifier = flat + (heal.plusModifier === true ? context.modifier : 0);
  if (heal.kind !== 'hitPoints') {
    return { kind: heal.kind, dice, modifier };
  }
  const restored = modifier + context.healBonus.flat + context.healBonus.perLevel * level;
  return context.maxHealDice && dice !== null ? { kind: heal.kind, dice: null, modifier: restored + highest(dice) } : { kind: heal.kind, dice, modifier: restored };
}

// What a spell heals at each slot level from its own, as dice text without the modifier, so its growth carries the
// healing bonuses.
function healTable(heal: SpellHeal, spellLevel: number, numbers: HealNumbers): Record<number, string> {
  const levels = Array.from({ length: SPELL_LEVELS + 1 - spellLevel }, (_, index) => spellLevel + index);
  return Object.fromEntries(
    levels.flatMap((level) => {
      const at = healAt(heal, level, { ...numbers, modifier: 0 });
      if (at === null) {
        return [];
      }
      return [[level, at.dice === null ? String(at.modifier) : `${at.dice} + ${String(at.modifier)}`]];
    }),
  );
}

// How a spell grows with the slot level, as the books put it ("+1d6 per slot level"). A cantrip grows with the
// character level instead, so it has none. A spell with several damage types names the type of each step, and two rolls
// that grow alike give one step (PHB p. 255, lightning arrow, whose two damage rolls grow together).
export function slotGrowth(data: SpellLineData, numbers: HealNumbers): SlotGrowth[] {
  if (data.level === 0) {
    return [];
  }
  const rolls = data.damage?.rolls ?? [];
  const damage = rolls
    .flatMap((roll): DamageGrowth[] => {
      const grows = roll.atSlotLevel === undefined ? null : steps(roll.atSlotLevel, diceStep, sameDiceStep);
      return grows === null ? [] : [{ kind: 'damage', ...grows.step, type: rolls.length > 1 ? roll.type : null, every: grows.every }];
    })
    .filter((step, index, all) => all.findIndex((other) => sameDamageGrowth(other, step)) === index);
  const countGrows =
    data.count?.atSlotLevel === undefined
      ? null
      : steps(data.count.atSlotLevel, (from, to) => (to > from ? to - from : null), (a, b) => a === b);
  const healGrows = data.heal === undefined ? null : steps(healTable(data.heal, data.level, numbers), diceStep, sameDiceStep);
  return [
    ...damage,
    ...(countGrows === null || data.count === undefined ? [] : [{ kind: 'count' as const, noun: data.count.noun, amount: countGrows.step, every: countGrows.every }]),
    ...(healGrows === null ? [] : [{ kind: 'heal' as const, ...healGrows.step, every: healGrows.every }]),
  ];
}

// What a spell does cast at `level` (a cantrip at the character level): only what its data gives, so a spell attack
// without a save shows no DC. A bonus goes on the first damage roll dealt at that level, not on one that lands on a
// second creature; with several beams, darts or rays the one-roll bonus stands apart.
export function spellLineAt(data: SpellLineData, context: SpellLineContext, level: number): SpellLineAt {
  const at = data.level === 0 ? context.characterLevel : level;
  const tableOf = <T>(tables: { atCharacterLevel?: Record<number, T>; atSlotLevel?: Record<number, T> }) =>
    data.level === 0 ? tables.atCharacterLevel : tables.atSlotLevel;
  const countTable = data.count === undefined ? undefined : tableOf(data.count);
  const amount = countTable === undefined ? null : levelValue(countTable, at);
  const count = data.count !== undefined && amount !== null && amount > 1 ? { noun: data.count.noun, amount } : null;
  const bonus = context.bonus.each + (count === null ? context.bonus.once : 0);
  const hitDamage: SpellDamagePart[] = [];
  const insteadDamage: SpellDamagePart[] = [];
  const anotherDamage: SpellDamagePart[] = [];
  const saveDamage: SpellDamagePart[] = [];
  let bonusLeft = bonus;
  for (const roll of data.damage?.rolls ?? []) {
    const table = tableOf(roll);
    const text = table === undefined ? null : levelValue(table, at);
    if (text === null) {
      continue;
    }
    const { dice, flat } = parseSpellDice(text);
    const modifier = flat + (roll.plusModifier === true ? context.modifier : 0);
    if (roll.another === true) {
      anotherDamage.push({ dice, modifier, type: roll.type });
      continue;
    }
    const withSave = data.save !== undefined && (data.attack === undefined || roll.save === true);
    let group = withSave ? saveDamage : hitDamage;
    if (roll.instead === true) {
      group = insteadDamage;
    }
    group.push({ dice, modifier: modifier + bonusLeft, type: roll.type });
    bonusLeft = 0;
  }
  const types = [...new Set([...insteadDamage, ...hitDamage, ...anotherDamage, ...saveDamage].map((part) => part.type))];
  const adept = new Set(context.adeptTypes.map((type) => type.toLowerCase()));
  const ignored = types.filter((type) => adept.has(type.toLowerCase()));
  let attack: SpellLineAt['attack'] = null;
  if (data.attack === 'weapon') {
    attack = { kind: 'weapon' };
  } else if (data.attack !== undefined) {
    attack = { kind: 'spell', toHit: context.attack };
  }
  return {
    attack,
    count,
    hitDamage,
    insteadDamage,
    anotherDamage,
    save: data.save === undefined ? null : { dc: context.dc, ability: data.save.ability, half: data.save.success === 'half' },
    saveDamage,
    bonusToOne: count === null ? 0 : context.bonus.once,
    conditions: data.conditions ?? [],
    heal: data.heal === undefined ? null : healAt(data.heal, level, context),
    ignoresResistance: ignored.length === 0 ? null : ignored.length === types.length ? { kind: 'all' } : { kind: 'some', types: ignored },
  };
}

export function isEmptyLine(line: SpellLineAt): boolean {
  return (
    line.attack === null &&
    line.count === null &&
    line.hitDamage.length === 0 &&
    line.insteadDamage.length === 0 &&
    line.anotherDamage.length === 0 &&
    line.save === null &&
    line.saveDamage.length === 0 &&
    line.conditions.length === 0 &&
    line.heal === null
  );
}
