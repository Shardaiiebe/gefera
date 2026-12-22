import { HIT_POINT_AMOUNT } from '@/rules/hitPoints';
import { shownRows } from '@/rules/lapsedRows';
import { amountsNeeded } from '@/rules/resources';
import { dawn, longRest, shortRest } from '@/rules/rests';
import type { Character, Range } from './character';
import { parseNumberField, type FieldIssue } from './characterInput';
import { HIT_DICE, type HitDie, type PlayResult, type Resource, type RestEvent } from './play';

export type RestField =
  | { key: string; kind: 'hitDie'; die: HitDie; left: number }
  | { key: string; kind: 'hitPoints' }
  | { key: string; kind: 'resource'; resource: Resource };

export type RestTexts = Readonly<Record<string, string>>;

export type RestIssues = Readonly<Record<string, FieldIssue>>;

export interface RestValues {
  hitDiceSpent: Record<HitDie, number>;
  hitPointsRegained: number;
  entered: Record<string, number>;
}

export type RestFormResult = { ok: true; values: RestValues } | { ok: false; issues: RestIssues };

export type RestRefusal = 'notEnoughHitDice' | 'invalidAmount' | 'noHitPoints';

// A short rest always asks for hit dice and HP; every rest asks for resources that come back by a rolled amount, but
// not for the hidden resources of picks whose requirement fails (`lapsed`).
export function restFields(character: Character, event: RestEvent, lapsed: ReadonlySet<string>): RestField[] {
  const resources = shownRows(amountsNeeded(character, event), lapsed).map(
    (resource): RestField => ({ key: `resource:${resource.id}`, kind: 'resource', resource }),
  );
  if (event !== 'shortRest') {
    return resources;
  }
  const dice = HIT_DICE.filter((die) => character.hitDice[die].max > 0).map(
    (die): RestField => ({
      key: `hitDie:${die}`,
      kind: 'hitDie',
      die,
      left: character.hitDice[die].max - character.hitDice[die].used,
    }),
  );
  return [...dice, { key: 'hitPoints', kind: 'hitPoints' }, ...resources];
}

export function restFieldRange(field: RestField): Range {
  switch (field.kind) {
    case 'hitDie':
      return { min: 0, max: field.left };
    case 'hitPoints':
      return { min: 0, max: HIT_POINT_AMOUNT.max };
    case 'resource':
      return { min: 0, max: field.resource.used };
  }
}

export function noRestValues(): RestValues {
  return { hitDiceSpent: { d6: 0, d8: 0, d10: 0, d12: 0 }, hitPointsRegained: 0, entered: {} };
}

// A die field with its own issue may still mean to spend dice, so it never adds an issue on the HP.
function spendsHitDice(fields: readonly RestField[], values: RestValues, issues: RestIssues): boolean {
  return fields.some(
    (field) => field.kind === 'hitDie' && (issues[field.key] !== undefined || values.hitDiceSpent[field.die] > 0),
  );
}

// An empty field counts as 0. SRD 5.1 page 87: HP on a short rest only comes from spending hit dice.
export function parseRestForm(fields: readonly RestField[], texts: RestTexts): RestFormResult {
  const values = noRestValues();
  const issues: Record<string, FieldIssue> = {};
  for (const field of fields) {
    const text = texts[field.key] ?? '';
    const parsed = text.trim() === '' ? { ok: true as const, value: 0 } : parseNumberField(text, restFieldRange(field));
    if (!parsed.ok) {
      issues[field.key] = parsed.issue;
      continue;
    }
    switch (field.kind) {
      case 'hitDie':
        values.hitDiceSpent[field.die] = parsed.value;
        break;
      case 'hitPoints':
        values.hitPointsRegained = parsed.value;
        break;
      case 'resource':
        values.entered[field.resource.id] = parsed.value;
        break;
    }
  }
  if (values.hitPointsRegained > 0 && !spendsHitDice(fields, values, issues)) {
    issues['hitPoints'] = { kind: 'noHitDiceSpent' };
  }
  return Object.keys(issues).length > 0 ? { ok: false, issues } : { ok: true, values };
}

export function firstRestIssue(fields: readonly RestField[], issues: RestIssues): string | undefined {
  return fields.find((field) => issues[field.key] !== undefined)?.key;
}

export function withoutRestIssue(issues: RestIssues, key: string): RestIssues {
  return Object.fromEntries(Object.entries(issues).filter(([other]) => other !== key));
}

export function restResult(character: Character, event: RestEvent, values: RestValues): PlayResult<RestRefusal> {
  switch (event) {
    case 'shortRest':
      return shortRest(character, values);
    case 'longRest':
      return longRest(character, values.entered);
    case 'dawn':
      return { ok: true, character: dawn(character, values.entered) };
  }
}
