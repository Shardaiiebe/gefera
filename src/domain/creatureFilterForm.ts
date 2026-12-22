import { MAX_LEVEL } from '@/rules/level';
import type { FieldResult } from './characterInput';
import { CHALLENGE_RATINGS, type Challenge, type CreatureFilter, type CreatureSize, type CreatureType } from './creature';
import { fieldOf, optionalNumber, parseSteps, rule, stepFields, stepForms, text, withOptional, type Issues, type StepFields, type StepForm } from './effectFormParts';
import { stepsFromTable, tableFromSteps } from './levelSteps';
import { FEATURE_LEVEL } from './packSchema';

export const CHALLENGE_PREFIX = 'challenge';

export type CreatureFilterField = 'creatureTypes' | 'flyFrom' | 'swimFrom' | StepFields<typeof CHALLENGE_PREFIX>;

// The creatures a companion can be, or those a widen adds. `storedChallenge`: the highest challenge table as the effect
// held it, kept while the steps still give the same limit at every level.
export interface CreatureFilterForm {
  types: CreatureType[];
  slugs: string[];
  challenge: StepForm[];
  storedChallenge: Challenge[] | null;
  maxSize: CreatureSize | '';
  flyFrom: string;
  swimFrom: string;
  noSwarms: boolean;
}

export function blankCreatureFilterForm(): CreatureFilterForm {
  return { types: [], slugs: [], challenge: [], storedChallenge: null, maxSize: '', flyFrom: '', swimFrom: '', noSwarms: false };
}

export function creatureFilterFormFrom(filter: CreatureFilter): CreatureFilterForm {
  const table = filter.maxChallenge;
  return {
    types: [...(filter.types ?? [])],
    slugs: [...(filter.slugs ?? [])],
    challenge: table === undefined ? [] : stepForms(stepsFromTable<Challenge | ''>(table, ''), (value) => value),
    storedChallenge: table === undefined ? null : [...table],
    maxSize: filter.maxSize ?? '',
    flyFrom: text(filter.flyFrom),
    swimFrom: text(filter.swimFrom),
    noSwarms: filter.swarms === false,
  };
}

function challengeOf(value: string): FieldResult<Challenge> {
  const challenge = CHALLENGE_RATINGS.find((rating) => rating === value);
  return challenge === undefined ? { ok: false, issue: { kind: 'notPicked' } } : { ok: true, value: challenge };
}

// The limit at each of the 20 levels, a shorter table's last value holding above it.
function everyLevel(table: readonly Challenge[]): (Challenge | undefined)[] {
  return Array.from({ length: MAX_LEVEL }, (_, index) => table[Math.min(index, table.length - 1)]);
}

// The table of all 20 levels, as the class level tables are written, or the stored one while it says the same.
function challengeTableOf(form: CreatureFilterForm, issues: Issues): Challenge[] | null | undefined {
  if (form.challenge.length === 0) {
    return null;
  }
  const steps = parseSteps(form.challenge, CHALLENGE_PREFIX, challengeOf);
  if (!steps.ok) {
    Object.assign(issues, steps.issues);
    return undefined;
  }
  const first = [...steps.value].sort((a, b) => a.level - b.level)[0]?.value ?? CHALLENGE_RATINGS[0];
  const table = tableFromSteps(steps.value, first);
  const stored = form.storedChallenge;
  return stored !== null && everyLevel(stored).every((value, index) => value === table[index]) ? [...stored] : table;
}

function widenEmpty(form: CreatureFilterForm): boolean {
  return (
    form.types.length === 0 &&
    form.slugs.length === 0 &&
    form.challenge.length === 0 &&
    form.maxSize === '' &&
    form.flyFrom.trim() === '' &&
    form.swimFrom.trim() === '' &&
    !form.noSwarms
  );
}

// A companion's creatures need a type or a creature; a widen needs any part.
export function creatureFilterOf(form: CreatureFilterForm, widen: boolean, issues: Issues): CreatureFilter | undefined {
  const maxChallenge = challengeTableOf(form, issues);
  const flyFrom = fieldOf('flyFrom', optionalNumber(form.flyFrom, FEATURE_LEVEL), issues);
  const swimFrom = fieldOf('swimFrom', optionalNumber(form.swimFrom, FEATURE_LEVEL), issues);
  if (widen ? widenEmpty(form) : form.types.length === 0 && form.slugs.length === 0) {
    rule('creatureTypes', widen ? 'emptyWiden' : 'noCreatures', issues);
    return undefined;
  }
  if (maxChallenge === undefined || flyFrom === undefined || swimFrom === undefined) {
    return undefined;
  }
  return {
    ...(form.types.length === 0 ? {} : { types: [...form.types] }),
    ...(form.slugs.length === 0 ? {} : { slugs: [...form.slugs] }),
    ...withOptional('maxChallenge', maxChallenge),
    ...(form.maxSize === '' ? {} : { maxSize: form.maxSize }),
    ...withOptional('flyFrom', flyFrom),
    ...withOptional('swimFrom', swimFrom),
    ...(form.noSwarms ? { swarms: false as const } : {}),
  };
}

// The fields in the order shown, and those of them under More.
export function creatureFilterFields(form: CreatureFilterForm): { own: CreatureFilterField[]; more: CreatureFilterField[] } {
  return { own: ['creatureTypes'], more: [...stepFields(CHALLENGE_PREFIX, form.challenge), 'flyFrom', 'swimFrom'] };
}

export function creatureFilterMoreFilled(form: CreatureFilterForm): boolean {
  return form.challenge.length > 0 || form.maxSize !== '' || form.flyFrom.trim() !== '' || form.swimFrom.trim() !== '' || form.noSwarms;
}
