import type { FieldIssue } from './characterInput';
import type { ChoiceIds } from './choiceIds';
import {
  effectFormFields,
  effectFormFrom,
  isSpellBonusTarget,
  parseEffectForm,
  SPELL_BONUS,
  type EffectChoice,
  type EffectForm,
  type SpellLevelOf,
} from './effectForm';
import type { Effect, EffectKind } from './effects';
import type { EntryType } from './pack';
import { effectSchema } from './packSchema';
import type { z } from './zodConfig';

// What the effect's form checks against: the ids it avoids, the library's spell levels, the entry it is on, and what
// its group takes (the kinds Add effect offers, and whether saving throws are left out).
export interface EffectJsonContext {
  ids: ChoiceIds;
  spellLevel: SpellLevelOf;
  entryType?: EntryType;
  featureOwner?: EntryType;
  kinds?: readonly EffectChoice[];
  noSaves?: true;
}

type EffectJsonResult = { ok: true; effect: Effect; form: EffectForm } | { ok: false; issue: FieldIssue };

const REFUSED: FieldIssue = { kind: 'effectJson', problem: 'refused' };

export function effectJsonOf(effect: Effect | { kind: EffectKind }): string {
  return JSON.stringify(effect, null, 2);
}

// The effect as Save would store it now, else the last saved one, else a blank one of the form's kind.
export function effectJsonText(form: EffectForm, saved: Effect | undefined, context: EffectJsonContext): string {
  const parsed = parseEffectForm(form, context.ids, context.spellLevel);
  return effectJsonOf(parsed.ok ? parsed.effect : (saved ?? { kind: form.kind }));
}

// The text "Edit as JSON" was last filled with, and the form it was filled from.
export interface EffectJsonFill {
  form: EffectForm;
  text: string;
}

// A field changed since the text was filled refills it, unless the text was edited since; null when it stays.
export function refilledJson(
  fill: EffectJsonFill,
  text: string,
  form: EffectForm,
  saved: Effect | undefined,
  context: EffectJsonContext,
): EffectJsonFill | null {
  return fill.form === form || text !== fill.text ? null : { form, text: effectJsonText(form, saved, context) };
}

function choiceOf(effect: Effect): EffectChoice {
  return effect.kind === 'bonus' && isSpellBonusTarget(effect.to) ? SPELL_BONUS : effect.kind;
}

const isSave = (effect: Effect) => effect.kind === 'proficiency' && effect.type === 'save';

// What the group takes, and whatever the edited effect already is, as its Save keeps that too.
function fitsHere(effect: Effect, saved: Effect | undefined, context: EffectJsonContext): boolean {
  const savedKind = saved === undefined ? null : choiceOf(saved);
  if (context.kinds !== undefined && !context.kinds.includes(choiceOf(effect)) && choiceOf(effect) !== savedKind) {
    return false;
  }
  return !(context.noSaves === true && isSave(effect) && !(saved !== undefined && isSave(saved)));
}

// A choice id the saved entry holds stays with the choice that had it, so a deleted choice's picks don't move over.
function takesSavedId(effect: Effect, saved: Effect | undefined, context: EffectJsonContext): boolean {
  return effect.kind === 'choose' && context.ids.saved.includes(effect.id) && !(saved?.kind === 'choose' && saved.id === effect.id);
}

function holds(json: unknown, path: readonly PropertyKey[]): boolean {
  let at = json;
  for (const key of path) {
    if (typeof at !== 'object' || at === null || !Object.hasOwn(at, key)) {
      return false;
    }
    at = Reflect.get(at, key);
  }
  return true;
}

// The first thing the schema refuses, in plain words where its kind allows.
function schemaIssue(json: unknown, issue: z.core.$ZodIssue | undefined): FieldIssue {
  if (issue === undefined) {
    return REFUSED;
  }
  const key = issue.path.map(String).join('.');
  if (issue.code === 'unrecognized_keys') {
    const unknown = issue.keys[0];
    return unknown === undefined ? REFUSED : { kind: 'jsonKey', problem: 'unknown', key: key === '' ? unknown : `${key}.${unknown}` };
  }
  if (issue.path.length === 0) {
    return issue.code === 'invalid_type' ? { kind: 'effectJson', problem: 'notEffect' } : REFUSED;
  }
  if (!holds(json, issue.path)) {
    return { kind: 'jsonKey', problem: 'missing', key };
  }
  const kind: unknown = key === 'kind' && typeof json === 'object' && json !== null ? Reflect.get(json, 'kind') : undefined;
  if (typeof kind === 'string') {
    return { kind: 'jsonKind', value: kind };
  }
  if ((issue.code === 'too_big' || issue.code === 'too_small') && issue.origin === 'number' && issue.inclusive === true) {
    return issue.code === 'too_big'
      ? { kind: 'jsonLimit', bound: 'atMost', key, limit: Number(issue.maximum) }
      : { kind: 'jsonLimit', bound: 'atLeast', key, limit: Number(issue.minimum) };
  }
  return { kind: 'jsonKey', problem: 'value', key };
}

// "Edit as JSON": the text read as one effect, held to the schema and to what the effect's form takes on Save. Its
// ids stay as written; the entry's Save checks them against the other effects. `saved` is the effect being edited.
export function effectFromJson(text: string, saved: Effect | undefined, context: EffectJsonContext): EffectJsonResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, issue: { kind: 'notJson' } };
  }
  const checked = effectSchema.safeParse(json);
  if (!checked.success) {
    return { ok: false, issue: schemaIssue(json, checked.error.issues[0]) };
  }
  const effect: Effect = checked.data;
  if (!fitsHere(effect, saved, context)) {
    return { ok: false, issue: { kind: 'effectJson', problem: 'kindNotHere' } };
  }
  if (takesSavedId(effect, saved, context)) {
    return { ok: false, issue: { kind: 'effectJson', problem: 'savedId' } };
  }
  const form = effectFormFrom(effect, context.entryType, context.featureOwner);
  const parsed = parseEffectForm(form, context.ids, context.spellLevel);
  if (!parsed.ok) {
    const first = effectFormFields(form).find((field) => parsed.issues[field] !== undefined);
    return { ok: false, issue: (first === undefined ? undefined : parsed.issues[first]) ?? Object.values(parsed.issues)[0] ?? REFUSED };
  }
  return { ok: true, effect: parsed.effect, form };
}
