import type { Ability } from '@/rules/abilities';
import type { Condition } from '@/rules/conditions';
import type { SpellCountNoun, SpellHealKind } from '@/rules/spellLine';
import { parseNumberField, type FieldIssue, type FieldResult, type SpellLineRule } from '../characterInput';
import {
  PACK_LIMITS,
  SPELL_DICE_PATTERN,
  type SPELL_SAVE_SUCCESS,
  type SpellAttack,
  type SpellDamageRoll,
  type SpellEntry,
} from '../pack';
import { SPELL_COUNT } from '../packSchema';
import { SPELL_LEVELS } from '../play';
import { parseRequiredText, type HomebrewFormIssues } from './shared';

export type SpellLineField = `line.${string}`;

export type SpellLineValues = Pick<SpellEntry, 'attack' | 'save' | 'damage' | 'count' | 'conditions' | 'heal'>;

interface StepRowForm {
  level: number;
  value: string;
}

// `byCharacterLevel`: the rows were made for a cantrip, so they are never read as slot levels or the other way round.
export interface StepsForm {
  byCharacterLevel: boolean;
  rows: StepRowForm[];
}

export interface DamageRollForm {
  type: string;
  steps: StepsForm;
  plusModifier: boolean;
  save: boolean;
  instead: boolean;
  another: boolean;
}

export type SaveSuccessForm = 'full' | (typeof SPELL_SAVE_SUCCESS)[number];

export interface SpellLineForm {
  attack: SpellAttack | null;
  save: Ability | null;
  success: SaveSuccessForm;
  damage: DamageRollForm[];
  count: { noun: SpellCountNoun; steps: StepsForm } | null;
  conditions: Condition[];
  heal: { kind: SpellHealKind; steps: StepsForm; plusModifier: boolean } | null;
}

export type StepsTable = `damage.${string}` | 'count' | 'heal';

const CANTRIP_STEP_LEVELS = [1, 5, 11, 17] as const;

export const lineField = {
  success: 'line.success',
  damageType: (roll: number): SpellLineField => `line.damage.${String(roll)}.type`,
  damageCheck: (roll: number, check: 'save' | 'instead' | 'another'): SpellLineField => `line.damage.${String(roll)}.${check}`,
  stepLevel: (table: StepsTable, row: number): SpellLineField => `line.${table}.${String(row)}.level`,
  stepValue: (table: StepsTable, row: number): SpellLineField => `line.${table}.${String(row)}.value`,
} as const;

export const damageTable = (roll: number): StepsTable => `damage.${String(roll)}`;

export function blankSpellLineForm(): SpellLineForm {
  return { attack: null, save: null, success: 'full', damage: [], count: null, conditions: [], heal: null };
}

// "On a success" counts only with a save, as it shows only then.
export function spellLineFilled(form: SpellLineForm): boolean {
  return form.attack !== null || form.save !== null || form.damage.length > 0 || form.count !== null || form.conditions.length > 0 || form.heal !== null;
}

// One row at the level the spell starts at: its own, or character level 1 for a cantrip.
export function blankSteps(spellLevel: number): StepsForm {
  return { byCharacterLevel: spellLevel === 0, rows: [{ level: spellLevel === 0 ? 1 : spellLevel, value: '' }] };
}

export function blankDamageRoll(spellLevel: number): DamageRollForm {
  return { type: '', steps: blankSteps(spellLevel), plusModifier: false, save: false, instead: false, another: false };
}

// The levels a row can be at: a cantrip's character levels where cantrips grow, a spell's slot levels from its own.
export function stepLevels(steps: StepsForm, spellLevel: number): number[] {
  if (steps.byCharacterLevel) {
    return [...CANTRIP_STEP_LEVELS];
  }
  const from = Math.max(1, spellLevel);
  return Array.from({ length: SPELL_LEVELS + 1 - from }, (_, index) => from + index);
}

// The row Add puts under the others: the next level offered above them, with the last row's value to start from.
export function nextStepRow(steps: StepsForm, spellLevel: number): StepRowForm | null {
  const highest = Math.max(0, ...steps.rows.map((row) => row.level));
  const level = stepLevels(steps, spellLevel).find((offered) => offered > highest);
  return level === undefined ? null : { level, value: steps.rows.at(-1)?.value ?? '' };
}

function shiftedSteps(steps: StepsForm, from: number, to: number): { steps: StepsForm; dropped: boolean } {
  const lowest = Math.min(...steps.rows.map((row) => row.level));
  if (steps.byCharacterLevel || lowest !== from) {
    return { steps, dropped: false };
  }
  const rows = steps.rows.map((row) => ({ ...row, level: row.level + to - from }));
  const kept = rows.filter((row) => row.level <= SPELL_LEVELS);
  return { steps: { ...steps, rows: kept }, dropped: kept.length < rows.length };
}

// Between cantrip and levelled spell every table starts over with one blank row, a roll keeping its type and ticks;
// healing stays for Save to refuse under Level, as a cantrip can't heal. Within levelled spells each slot table that
// starts at the old level moves along, rows past 9th dropped, and any other stays for Save to refuse under Level.
export function shiftedLine(line: SpellLineForm, from: number, to: number): { line: SpellLineForm; dropped: boolean } {
  if (from === to) {
    return { line, dropped: false };
  }
  if (from === 0 || to === 0) {
    return {
      line: {
        ...line,
        damage: line.damage.map((roll) => ({ ...roll, steps: blankSteps(to) })),
        count: line.count === null ? null : { ...line.count, steps: blankSteps(to) },
        heal: line.heal === null || to === 0 ? line.heal : { ...line.heal, steps: blankSteps(to) },
      },
      dropped: false,
    };
  }
  const damage = line.damage.map((roll) => ({ roll, shifted: shiftedSteps(roll.steps, from, to) }));
  const count = line.count === null ? null : shiftedSteps(line.count.steps, from, to);
  const heal = line.heal === null ? null : shiftedSteps(line.heal.steps, from, to);
  return {
    line: {
      ...line,
      damage: damage.map(({ roll, shifted }) => ({ ...roll, steps: shifted.steps })),
      count: line.count === null || count === null ? null : { ...line.count, steps: count.steps },
      heal: line.heal === null || heal === null ? null : { ...line.heal, steps: heal.steps },
    },
    dropped: [...damage.map(({ shifted }) => shifted), ...(count === null ? [] : [count]), ...(heal === null ? [] : [heal])].some((each) => each.dropped),
  };
}

function stepsFrom<T>(table: Readonly<Record<number, T>>, byCharacterLevel: boolean): StepsForm {
  return {
    byCharacterLevel,
    rows: Object.entries(table)
      .map(([key, value]) => ({ level: Number(key), value: String(value) }))
      .sort((a, b) => a.level - b.level),
  };
}

function rollFormFrom(roll: SpellDamageRoll): DamageRollForm {
  return {
    type: roll.type,
    steps: stepsFrom(roll.atCharacterLevel ?? roll.atSlotLevel ?? {}, roll.atCharacterLevel !== undefined),
    plusModifier: roll.plusModifier === true,
    save: roll.save === true,
    instead: roll.instead === true,
    another: roll.another === true,
  };
}

export function spellLineFormFrom(line: SpellLineValues): SpellLineForm {
  const { attack, save, damage, count, conditions, heal } = line;
  return {
    attack: attack ?? null,
    save: save?.ability ?? null,
    success: save?.success ?? 'full',
    damage: (damage?.rolls ?? []).map(rollFormFrom),
    count:
      count === undefined
        ? null
        : { noun: count.noun, steps: stepsFrom(count.atCharacterLevel ?? count.atSlotLevel ?? {}, count.atCharacterLevel !== undefined) },
    conditions: [...(conditions ?? [])],
    heal: heal === undefined ? null : { kind: heal.kind, steps: stepsFrom(heal.atSlotLevel, false), plusModifier: heal.plusModifier === true },
  };
}

const lineIssue = (rule: SpellLineRule): FieldIssue => ({ kind: 'spellLine', rule });

// "8D6", "3d4+3" and "3d4 + 3" all read as the pack writes them; a space anywhere else is refused.
export function spellDiceText(text: string): string {
  return text.trim().replaceAll('D', 'd').replace(/\s*\+\s*/g, ' + ');
}

function parseDice(text: string): FieldResult<string> {
  const dice = spellDiceText(text);
  if (dice === '') {
    return { ok: false, issue: { kind: 'noText' } };
  }
  return SPELL_DICE_PATTERN.test(dice) ? { ok: true, value: dice } : { ok: false, issue: lineIssue('dice') };
}

interface ParsedSteps<T> {
  table: Record<number, T>;
  // The rows don't fit the spell's level any more: another kind of level, or a slot level below the spell's.
  offLevel: boolean;
}

// A slot table starts at the spell's level; a cantrip's starts at character level 1 where `cantripStart` says so (its
// damage can start later, as booming blade's thunder on a hit at 5th).
function parseSteps<T>(
  steps: StepsForm,
  table: StepsTable,
  spellLevel: number,
  cantripStart: boolean,
  parseCell: (text: string) => FieldResult<T>,
  issues: HomebrewFormIssues,
): ParsedSteps<T> {
  const offLevel = steps.byCharacterLevel !== (spellLevel === 0) || (!steps.byCharacterLevel && steps.rows.some((row) => row.level < spellLevel));
  const cells: Record<number, T> = {};
  steps.rows.forEach((row, index) => {
    const cell = parseCell(row.value);
    if (cell.ok) {
      cells[row.level] = cell.value;
    } else {
      issues[lineField.stepValue(table, index)] = cell.issue;
    }
    if (steps.rows.slice(0, index).some((before) => before.level === row.level)) {
      issues[lineField.stepLevel(table, index)] = { kind: 'duplicate' };
    }
  });
  const start = steps.byCharacterLevel ? 1 : spellLevel;
  const startRequired = !steps.byCharacterLevel || cantripStart;
  if (!offLevel && startRequired && steps.rows.length > 0 && !steps.rows.some((row) => row.level === start)) {
    issues[lineField.stepLevel(table, 0)] ??= lineIssue(steps.byCharacterLevel ? 'firstCharacterLevel' : 'firstStep');
  }
  return { table: cells, offLevel };
}

// "0" is the modifier alone, so only a roll that adds the modifier has it.
function diceCell(plusModifier: boolean) {
  return (text: string): FieldResult<string> => {
    const dice = parseDice(text);
    return dice.ok && dice.value === '0' && !plusModifier ? { ok: false, issue: lineIssue('modifierAlone') } : dice;
  };
}

const countCell = (text: string) => parseNumberField(text, SPELL_COUNT);

const byLevel = <T>(steps: StepsForm, table: Record<number, T>) =>
  steps.byCharacterLevel ? { atCharacterLevel: table } : { atSlotLevel: table };

function rollIssues(roll: DamageRollForm, index: number, form: SpellLineForm, issues: HomebrewFormIssues) {
  if (roll.save && (form.attack === null || form.save === null)) {
    issues[lineField.damageCheck(index, 'save')] = lineIssue('saveNeedsBoth');
  }
  if (roll.instead && form.attack !== 'weapon') {
    issues[lineField.damageCheck(index, 'instead')] = lineIssue('insteadNeedsWeapon');
  } else if (roll.instead && roll.save) {
    issues[lineField.damageCheck(index, 'instead')] = lineIssue('insteadNotSave');
  }
  if (roll.another && (roll.save || roll.instead)) {
    issues[lineField.damageCheck(index, 'another')] = lineIssue('anotherAlone');
  }
}

type SpellLineResult = { ok: true; line: SpellLineValues } | { ok: false; issues: HomebrewFormIssues };

// The line's fields for a spell of `spellLevel`, only those in use, so a spell without a line has none. Rows that don't
// fit the level are refused on Level, as a level change leaves them.
export function parseSpellLine(form: SpellLineForm, spellLevel: number): SpellLineResult {
  const issues: HomebrewFormIssues = {};
  let offLevel = false;
  const rolls = form.damage.map((roll, index): SpellDamageRoll => {
    const type = parseRequiredText(roll.type, PACK_LIMITS.shortTextMaxLength);
    if (!type.ok) {
      issues[lineField.damageType(index)] = type.issue;
    }
    const steps = parseSteps(roll.steps, damageTable(index), spellLevel, false, diceCell(roll.plusModifier), issues);
    offLevel ||= steps.offLevel;
    rollIssues(roll, index, form, issues);
    return {
      type: type.ok ? type.value : '',
      ...byLevel(roll.steps, steps.table),
      ...(roll.plusModifier ? { plusModifier: true as const } : {}),
      ...(roll.save ? { save: true as const } : {}),
      ...(roll.instead ? { instead: true as const } : {}),
      ...(roll.another ? { another: true as const } : {}),
    };
  });
  if (form.save !== null && form.success === 'half' && rolls.length === 0) {
    issues[lineField.success] = lineIssue('halfNeedsDamage');
  }
  const count = form.count === null ? null : parseSteps(form.count.steps, 'count', spellLevel, true, countCell, issues);
  const heal = form.heal === null ? null : parseSteps(form.heal.steps, 'heal', spellLevel, true, diceCell(form.heal.plusModifier), issues);
  offLevel ||= (count?.offLevel ?? false) || (heal?.offLevel ?? false);
  if (offLevel) {
    issues.level = { kind: 'lineLevel' };
  }
  if (Object.keys(issues).length > 0) {
    return { ok: false, issues };
  }
  return {
    ok: true,
    line: {
      ...(form.attack === null ? {} : { attack: form.attack }),
      ...(form.save === null ? {} : { save: form.success === 'full' ? { ability: form.save } : { ability: form.save, success: form.success } }),
      ...(rolls.length === 0 ? {} : { damage: { rolls } }),
      ...(form.count === null || count === null ? {} : { count: { noun: form.count.noun, ...byLevel(form.count.steps, count.table) } }),
      ...(form.conditions.length === 0 ? {} : { conditions: [...form.conditions] }),
      ...(form.heal === null || heal === null
        ? {}
        : { heal: { kind: form.heal.kind, atSlotLevel: heal.table, ...(form.heal.plusModifier ? { plusModifier: true as const } : {}) } }),
    },
  };
}

export function stepsFields(steps: StepsForm, table: StepsTable): SpellLineField[] {
  return steps.rows.flatMap((_, index) => [lineField.stepLevel(table, index), lineField.stepValue(table, index)]);
}

// In the order the group shows them, for the first refused field to take focus.
export function spellLineFields(form: SpellLineForm): SpellLineField[] {
  return [
    lineField.success,
    ...form.damage.flatMap((roll, index) => [
      lineField.damageType(index),
      ...stepsFields(roll.steps, damageTable(index)),
      lineField.damageCheck(index, 'save'),
      lineField.damageCheck(index, 'instead'),
      lineField.damageCheck(index, 'another'),
    ]),
    ...(form.count === null ? [] : stepsFields(form.count.steps, 'count')),
    ...(form.heal === null ? [] : stepsFields(form.heal.steps, 'heal')),
  ];
}
