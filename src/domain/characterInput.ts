import type { Ability } from '@/rules/abilities';
import {
  budgetFits,
  POINT_BUY_BUDGET,
  scoreRefusal,
  type AbilityRules,
  type AbilityScores,
  type ScoreRefusal,
} from '@/rules/abilityMethods';
import { totalLevel } from '@/rules/level';
import type { SkillProficiency } from '@/rules/skills';
import { CHARACTER_LIMITS, type Range } from './character';
import { parseHundredths } from './decimal';
import { ITEM_LIMITS } from './inventory';
import { NAME_MAX_LENGTH, parseName, type Name } from './name';
import { parseWholeNumber } from './wholeNumber';

export type FieldIssue =
  | { kind: 'range'; min: number; max: number }
  | ScoreRefusal
  | { kind: 'budgetBelowSpent' }
  | { kind: 'empty' }
  | { kind: 'tooLong'; max: number }
  | { kind: 'totalLevel'; max: number }
  | { kind: 'containerQuantity' }
  | { kind: 'noText' }
  | { kind: 'sessionDate' }
  | { kind: 'noSubject' }
  | { kind: 'noHitDiceSpent' }
  | { kind: 'tooManyBlocks'; max: number }
  | { kind: 'paragraphTooLong'; max: number }
  | { kind: 'tooManyListItems'; max: number }
  | { kind: 'listItemTooLong'; max: number }
  | { kind: 'pieceValue' }
  | { kind: 'packId' }
  | { kind: 'reservedPackId' }
  | { kind: 'noMaker' }
  | { kind: 'nameTaken' }
  | { kind: 'entryNameTaken' }
  | { kind: 'dice' }
  | { kind: 'damageType' }
  | { kind: 'rangePair' }
  | { kind: 'anyAbilityTwo' }
  | { kind: 'duplicate' }
  | { kind: 'replacesItself' }
  | { kind: 'noPick' }
  | { kind: 'bookWithKnown' }
  | { kind: 'noOptions' }
  | { kind: 'fewerOptions' }
  | { kind: 'tooMany'; max: number }
  | { kind: 'lineLevel' }
  | { kind: 'spellLine'; rule: SpellLineRule }
  | { kind: 'noParent' }
  | { kind: 'noClass' }
  | { kind: 'lapsedGrant'; name: string; source: string }
  | { kind: 'notZero' }
  | { kind: 'noSteps' }
  | { kind: 'notPicked' }
  | { kind: 'walkItself' }
  | { kind: 'effectIds' }
  | { kind: 'loneSwapGroup' }
  | { kind: 'sharedResource' }
  | { kind: 'effectsNeedGear' }
  | { kind: 'hoverNeedsFly' }
  | { kind: 'longRange' }
  | { kind: 'flatDamage' }
  | { kind: 'partNameTaken' }
  | { kind: 'spellAttackWithoutTerm' }
  | { kind: 'spellAttackTerm' }
  | { kind: 'creatureText'; max: number }
  | { kind: 'workedOutRange'; value: number; min: number; max: number }
  | { kind: 'noBase' }
  | { kind: 'effectRule'; rule: EffectRule }
  | { kind: 'notJson' }
  | { kind: 'effectJson'; problem: EffectJsonProblem }
  | { kind: 'jsonKey'; problem: JsonKeyProblem; key: string }
  | { kind: 'jsonKind'; value: string }
  | { kind: 'jsonLimit'; bound: 'atLeast' | 'atMost'; key: string; limit: number };

// What the spell line editor refuses beyond a plain field: each refinement of the pack schema, under its own field.
export const SPELL_LINE_RULES = [
  'dice',
  'modifierAlone',
  'firstStep',
  'firstCharacterLevel',
  'saveNeedsBoth',
  'insteadNeedsWeapon',
  'insteadNotSave',
  'anotherAlone',
  'halfNeedsDamage',
] as const;

export type SpellLineRule = (typeof SPELL_LINE_RULES)[number];

// What an effect form refuses beyond a plain field: the refinements of the pack schema a field can show.
export const EFFECT_RULES = [
  'healingInState',
  'withinItself',
  'startsOwnState',
  'offInOwnState',
  'offInStarted',
  'offInEnclosing',
  'regainAndStarts',
  'givesBackSpent',
  'initiativeLine',
  'initiativeAndRest',
  'countOrLevels',
  'pactPrice',
  'slotTable',
  'noCreatures',
  'emptyWiden',
  'unknownCreature',
  'creaturesNeedForm',
  'bringsUpAlone',
  'slotAlone',
  'perSlotNeedsSlot',
  'healAlone',
  'healNeedsUse',
] as const;

export type EffectRule = (typeof EFFECT_RULES)[number];

// What "Edit as JSON" refuses in the text as a whole, and at one key of it.
export const EFFECT_JSON_PROBLEMS = ['notEffect', 'kindNotHere', 'savedId', 'refused'] as const;
export const JSON_KEY_PROBLEMS = ['missing', 'unknown', 'value'] as const;

type EffectJsonProblem = (typeof EFFECT_JSON_PROBLEMS)[number];
type JsonKeyProblem = (typeof JSON_KEY_PROBLEMS)[number];

export type FieldResult<T> = { ok: true; value: T } | { ok: false; issue: FieldIssue };

export type NumberParser<N extends number | null> = (text: string, range: Range) => FieldResult<N>;

export interface ClassRow<L extends number | null = number | null> {
  name: string;
  level: L;
}

export function parseNumberField(text: string, range: Range): FieldResult<number> {
  const parsed = parseWholeNumber(text, range.min, range.max);
  return parsed.ok ? parsed : { ok: false, issue: { kind: 'range', min: range.min, max: range.max } };
}

export function parseBonusField(text: string, range: Range): FieldResult<number> {
  return parseNumberField(text.trim().replace(/^\+(?=\d)/, ''), range);
}

export function parseOptionalNumberField(text: string, range: Range): FieldResult<number | null> {
  return text.trim() === '' ? { ok: true, value: null } : parseNumberField(text, range);
}

export function parseMethodScoreField(
  text: string,
  rules: AbilityRules,
  scores: AbilityScores,
  ability: Ability,
): FieldResult<number | null> {
  const parsed = parseOptionalNumberField(text, CHARACTER_LIMITS.abilityScore);
  if (!parsed.ok || parsed.value === null) {
    return parsed;
  }
  const refusal = scoreRefusal(rules, scores, ability, parsed.value);
  return refusal === null ? parsed : { ok: false, issue: refusal };
}

export function parsePointBuyBudgetField(text: string, scores: AbilityScores): FieldResult<number> {
  const parsed = parseNumberField(text, POINT_BUY_BUDGET);
  return !parsed.ok || budgetFits(scores, parsed.value) ? parsed : { ok: false, issue: { kind: 'budgetBelowSpent' } };
}

// The range issue is in pounds, the unit the field shows.
export function parseWeightField(text: string): FieldResult<number> {
  const { min, max } = ITEM_LIMITS.weightHundredths;
  const parsed = parseHundredths(text, min, max);
  return parsed.ok ? parsed : { ok: false, issue: { kind: 'range', min: min / 100, max: max / 100 } };
}

export function parseNameField(text: string): FieldResult<Name> {
  const parsed = parseName(text);
  if (parsed.ok) {
    return { ok: true, value: parsed.name };
  }
  return {
    ok: false,
    issue: parsed.reason === 'empty' ? { kind: 'empty' } : { kind: 'tooLong', max: NAME_MAX_LENGTH },
  };
}

export function parseOptionalNameField(text: string): FieldResult<Name | ''> {
  return text.trim() === '' ? { ok: true, value: '' } : parseNameField(text);
}

export function parseTextField(text: string, maxLength: number): FieldResult<string> {
  const value = text.trim();
  return value.length > maxLength ? { ok: false, issue: { kind: 'tooLong', max: maxLength } } : { ok: true, value };
}

export function parseClassLevelField<L extends number | null>(
  classes: readonly ClassRow[],
  index: number,
  text: string,
  parseNumber: NumberParser<L>,
): FieldResult<L> {
  const parsed = parseNumber(text, CHARACTER_LIMITS.classLevel);
  if (!parsed.ok || parsed.value === null) {
    return parsed;
  }
  const others = totalLevel(classes.filter((_, position) => position !== index));
  return others + parsed.value > CHARACTER_LIMITS.totalLevelMax
    ? { ok: false, issue: { kind: 'totalLevel', max: CHARACTER_LIMITS.totalLevelMax } }
    : parsed;
}

function copyClasses<L extends number | null>(classes: readonly ClassRow<L>[]): ClassRow<L>[] {
  return classes.map((entry) => ({ ...entry }));
}

// The row count limit only matters for empty levels: every filled row counts at least 1 towards the total.
export function canAddClass(classes: readonly ClassRow[]): boolean {
  return (
    classes.length < CHARACTER_LIMITS.totalLevelMax &&
    totalLevel(classes) + CHARACTER_LIMITS.classLevel.min <= CHARACTER_LIMITS.totalLevelMax
  );
}

export function addClass<L extends number | null>(classes: readonly ClassRow<L>[], blankLevel: L): ClassRow<L>[] {
  const copy = copyClasses(classes);
  return canAddClass(classes) ? [...copy, { name: '', level: blankLevel }] : copy;
}

export function removeClass<L extends number | null>(classes: readonly ClassRow<L>[], index: number): ClassRow<L>[] {
  return classes.length <= 1 ? copyClasses(classes) : copyClasses(classes.filter((_, position) => position !== index));
}

export function changeClass<L extends number | null>(
  classes: readonly ClassRow<L>[],
  index: number,
  patch: Partial<ClassRow<L>>,
): ClassRow<L>[] {
  return classes.map((entry, position) => (position === index ? { ...entry, ...patch } : { ...entry }));
}

const NEXT_PROFICIENCY: Record<SkillProficiency, SkillProficiency> = {
  none: 'proficient',
  proficient: 'expertise',
  expertise: 'none',
};

export function nextProficiency(current: SkillProficiency): SkillProficiency {
  return NEXT_PROFICIENCY[current];
}
