import type { Ability } from './abilities';
import type { SkillId } from './skills';
import type { SpellCountNoun } from './spellLine';

export const DICE = [4, 6, 8, 10, 12, 20, 100] as const;

export const ROLL_LIMITS = {
  maxDicePerKind: 20,
  maxModifier: 20,
} as const;

export const ROLL_MODES = ['none', 'advantage', 'disadvantage'] as const;
export type RollMode = (typeof ROLL_MODES)[number];

export interface DiceGroup {
  sides: number;
  count: number;
}

// Groups are sorted by sides with no empty group, so equal rolls are equal values.
export interface RollSpec {
  dice: readonly DiceGroup[];
  modifier: number;
  mode: RollMode;
}

export type RandomDie = (sides: number) => number;

export interface RolledDie {
  sides: number;
  value: number;
  kept: boolean;
}

export interface RollResult {
  spec: RollSpec;
  dice: readonly RolledDie[];
  total: number;
  natural: 20 | 1 | null;
}

export const EMPTY_ROLL: RollSpec = { dice: [], modifier: 0, mode: 'none' };

const D20 = 20;

export function diceCount(spec: RollSpec, sides: number): number {
  return spec.dice.find((group) => group.sides === sides)?.count ?? 0;
}

export function hasDice(spec: RollSpec): boolean {
  return spec.dice.length > 0;
}

export function advantageApplies(spec: RollSpec): boolean {
  return spec.dice.length === 1 && spec.dice[0]?.sides === D20 && spec.dice[0].count === 1;
}

function withCount(spec: RollSpec, sides: number, count: number): RollSpec {
  const others = spec.dice.filter((group) => group.sides !== sides);
  const dice = (count > 0 ? [...others, { sides, count }] : others).sort((a, b) => a.sides - b.sides);
  const next = { ...spec, dice };
  return advantageApplies(next) ? next : { ...next, mode: 'none' };
}

export function canAddDie(spec: RollSpec, sides: number): boolean {
  return diceCount(spec, sides) < ROLL_LIMITS.maxDicePerKind;
}

export function addDie(spec: RollSpec, sides: number): RollSpec {
  return canAddDie(spec, sides) ? withCount(spec, sides, diceCount(spec, sides) + 1) : spec;
}

export function removeDie(spec: RollSpec, sides: number): RollSpec {
  const count = diceCount(spec, sides);
  return count > 0 ? withCount(spec, sides, count - 1) : spec;
}

export function canChangeModifier(spec: RollSpec, step: 1 | -1): boolean {
  return Math.abs(spec.modifier + step) <= ROLL_LIMITS.maxModifier;
}

export function changeModifier(spec: RollSpec, step: 1 | -1): RollSpec {
  return canChangeModifier(spec, step) ? { ...spec, modifier: spec.modifier + step } : spec;
}

export function setMode(spec: RollSpec, mode: RollMode): RollSpec {
  return advantageApplies(spec) ? { ...spec, mode } : { ...spec, mode: 'none' };
}

export function modifierText(modifier: number): string {
  return modifier > 0 ? `+${String(modifier)}` : String(modifier);
}

export function groupText(group: DiceGroup): string {
  return `${String(group.count)}d${String(group.sides)}`;
}

export function rollText(spec: RollSpec): string {
  const dice = spec.dice.map(groupText).join(' + ');
  if (spec.modifier === 0) {
    return dice;
  }
  const sign = spec.modifier > 0 ? '+' : '-';
  const amount = String(Math.abs(spec.modifier));
  return dice === '' ? modifierText(spec.modifier) : `${dice} ${sign} ${amount}`;
}

function rollD20s(mode: RollMode, random: RandomDie): RolledDie[] {
  const first = random(D20);
  const second = random(D20);
  const keepFirst = mode === 'advantage' ? first >= second : first <= second;
  return [
    { sides: D20, value: first, kept: keepFirst },
    { sides: D20, value: second, kept: !keepFirst },
  ];
}

function normaliseSpec(spec: RollSpec): RollSpec {
  const dice = spec.dice.filter((group) => group.count > 0).sort((a, b) => a.sides - b.sides);
  return setMode({ ...spec, dice }, spec.mode);
}

export function rollDice(input: RollSpec, random: RandomDie): RollResult {
  const spec = normaliseSpec(input);
  const twoD20s = advantageApplies(spec) && spec.mode !== 'none';
  const dice = twoD20s
    ? rollD20s(spec.mode, random)
    : spec.dice.flatMap((group) =>
        Array.from({ length: group.count }, () => ({ sides: group.sides, value: random(group.sides), kept: true })),
      );
  const kept = dice.filter((die) => die.kept);
  const total = kept.reduce((sum, die) => sum + die.value, spec.modifier);
  const lone = advantageApplies(spec) ? kept[0]?.value : undefined;
  return { spec, dice, total, natural: lone === D20 ? 20 : lone === 1 ? 1 : null };
}

// `type` is a damage type, null for a d20 roll or untyped dice. `criticalDice` are added to the doubled dice on a
// critical (Brutal Critical).
export interface RollPart {
  spec: RollSpec;
  type: string | null;
  criticalDice?: readonly DiceGroup[];
}

export interface RolledPart {
  type: string | null;
  result: RollResult;
}

export interface RollOutcome {
  parts: readonly RolledPart[];
  total: number;
  natural: 20 | 1 | null;
  critical: boolean;
}

// SRD 5.1, Critical Hits: "Roll all of the attack's damage dice twice and add them together. Then add any relevant
// modifiers as normal."
export function doubleDice(spec: RollSpec): RollSpec {
  return { ...spec, dice: spec.dice.map((group) => ({ ...group, count: group.count * 2 })) };
}

function withDice(spec: RollSpec, groups: readonly DiceGroup[]): RollSpec {
  return groups.reduce((sum, group) => withCount(sum, group.sides, diceCount(sum, group.sides) + group.count), spec);
}

function rollPart(part: RollPart, random: RandomDie, critical: boolean): RolledPart {
  const result = rollDice(critical ? withDice(doubleDice(part.spec), part.criticalDice ?? []) : part.spec, random);
  return { type: part.type, result: part.type === null ? result : { ...result, total: Math.max(0, result.total) } };
}

export function rollOutcome(parts: readonly RollPart[], random: RandomDie, { critical }: { critical: boolean }): RollOutcome {
  const rolled = parts.map((part) => rollPart(part, random, critical));
  const total = rolled.reduce((sum, part) => sum + part.result.total, 0);
  const natural = rolled.length === 1 ? (rolled[0]?.result.natural ?? null) : null;
  return { parts: rolled, total, natural, critical };
}

const DICE_TEXT = /^(?:([1-9]\d*)d(\d+)|(\d+))(?: \+ (\d+))?$/;

// The dice texts of packs and sheet lines: "2d6", "1", "3d4 + 3", "20".
export function diceText(text: string): { dice: DiceGroup[]; flat: number } | null {
  const match = DICE_TEXT.exec(text);
  if (match === null) {
    return null;
  }
  const [, count, sides, number, added] = match;
  const flat = Number(number ?? 0) + Number(added ?? 0);
  if (count === undefined || sides === undefined) {
    return { dice: [], flat };
  }
  const group = { sides: Number(sides), count: Number(count) };
  return DICE.some((die) => die === group.sides) ? { dice: [group], flat } : null;
}

export const ROLL_LABEL_KINDS = [
  'check',
  'save',
  'skill',
  'initiative',
  'tool',
  'attack',
  'damage',
  'healing',
  'deathSave',
  'hitDice',
  'hitPoints',
  'startingGold',
  'regain',
] as const;
export type RollLabelKind = (typeof ROLL_LABEL_KINDS)[number];

// The damage parts of a spell line: on its hit, instead of a weapon's damage, to a second creature, with the save.
export const ROLL_LABEL_PARTS = ['hit', 'instead', 'another', 'save'] as const;
export type RollLabelPart = (typeof ROLL_LABEL_PARTS)[number];

// What a roll was for, worded only by the view. Ability and skill ids are translated there; a name is a pack entry's
// name as it stands. `copy` is the beam, dart or ray a roll belongs to. `count` is the darts one damage roll covers, its
// outcome holding one run of parts per dart. `critical` notes an attack that is a critical hit by the attacker's critical
// range, for a line rolled after it. `minimum` notes the hit dice a feat raised to its minimum (Durable).
interface RollCopy {
  noun: SpellCountNoun;
  index: number;
}

interface RollCount {
  noun: SpellCountNoun;
  amount: number;
}

export interface RollMinimum {
  name: string;
  value: number;
  raised: number;
}

// `by` names who rolled when that isn't the character: a companion or an ally.
export type RollLabel = (
  | { kind: 'check' | 'save'; ability: Ability }
  | { kind: 'skill'; skill: SkillId }
  | { kind: 'initiative' }
  | { kind: 'tool'; name: string }
  | { kind: 'attack'; name: string; copy: RollCopy | null; critical?: true }
  | { kind: 'damage'; name: string; copy: RollCopy | null; count: RollCount | null; part: RollLabelPart | null }
  | { kind: 'healing'; name: string }
  | { kind: 'deathSave' | 'hitPoints' }
  | { kind: 'hitDice'; minimum?: RollMinimum }
  | { kind: 'startingGold'; times: number }
  | { kind: 'regain'; name: string }
) & { by?: string };

export function withBy(label: RollLabel, by: string | null): RollLabel {
  return by === null ? label : { ...label, by };
}
