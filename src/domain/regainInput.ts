import type { RegainOption } from '@/rules/regain';
import type { Range } from './character';
import { parseNumberField, type FieldIssue, type FieldResult } from './characterInput';
import { PLAY_LIMITS } from './play';

// One number field per level a slot regain can give a slot of.
export interface RegainField {
  key: string;
  level: number;
  spent: number;
  max: number;
}

export type RegainTexts = Readonly<Record<string, string>>;

export type RegainIssues = Readonly<Record<string, FieldIssue>>;

export type RegainFormResult = { ok: true; slots: Record<number, number> } | { ok: false; issues: RegainIssues };

// A bought slot may add one past the maximum, so only a free regain stops at what is spent.
export function regainFields(options: readonly RegainOption[]): RegainField[] {
  return options.map(({ level, spent, price }) => ({
    key: `level:${String(level)}`,
    level,
    spent,
    max: price === null ? spent : PLAY_LIMITS.extraSlots.max,
  }));
}

export function regainFieldRange(field: RegainField): Range {
  return { min: 0, max: field.max };
}

function parsedField(field: RegainField, texts: RegainTexts): FieldResult<number> {
  const text = texts[field.key] ?? '';
  return text.trim() === '' ? { ok: true, value: 0 } : parseNumberField(text, regainFieldRange(field));
}

// An empty field counts as 0.
export function parseRegainForm(fields: readonly RegainField[], texts: RegainTexts): RegainFormResult {
  const slots: Record<number, number> = {};
  const issues: Record<string, FieldIssue> = {};
  for (const field of fields) {
    const parsed = parsedField(field, texts);
    if (parsed.ok) {
      slots[field.level] = parsed.value;
    } else {
      issues[field.key] = parsed.issue;
    }
  }
  return Object.keys(issues).length > 0 ? { ok: false, issues } : { ok: true, slots };
}

// What the valid fields pick so far, in slot levels or in slots; a field that isn't valid counts as 0.
export function pickedSoFar(fields: readonly RegainField[], texts: RegainTexts, per: 'level' | 'slot'): number {
  return fields.reduce((sum, field) => {
    const parsed = parsedField(field, texts);
    return parsed.ok ? sum + parsed.value * (per === 'level' ? field.level : 1) : sum;
  }, 0);
}

function rollRange(die: number): Range {
  return { min: 1, max: die };
}

export function parseRoll(text: string, die: number): FieldResult<number> {
  return parseNumberField(text, rollRange(die));
}

export function firstRegainIssue(fields: readonly RegainField[], issues: RegainIssues): string | undefined {
  return fields.find((field) => issues[field.key] !== undefined)?.key;
}

export function withoutRegainIssue(issues: RegainIssues, key: string): RegainIssues {
  return Object.fromEntries(Object.entries(issues).filter(([other]) => other !== key));
}
