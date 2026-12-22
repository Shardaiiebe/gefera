import { plainLine } from '../homebrewText';
import { PACK_LIMITS } from '../pack';
import { REQUIREMENT_LISTS_MAX } from '../packSchema';
import type { HomebrewFormIssues, RowField } from './shared';

export const REPLACES_MAX = REQUIREMENT_LISTS_MAX;

type ReplacesResult = { ok: true; replaces: { replaces?: string[] } } | { ok: false; issues: HomebrewFormIssues };

export function replacesFields(rows: readonly string[]): RowField[] {
  return rows.map((_, index) => `replaces.${String(index)}` as const);
}

const key = (text: string) => text.toLocaleLowerCase('en');

// Empty rows are left out. An entry never replaces itself, by its slug or its name.
export function parseReplaces(rows: readonly string[], own: { slug: string; name: string }): ReplacesResult {
  const issues: HomebrewFormIssues = {};
  const seen: string[] = [];
  rows.forEach((row, index) => {
    const value = plainLine(row);
    const field = `replaces.${String(index)}` as const;
    if (value === '') {
      return;
    }
    if (value.length > PACK_LIMITS.nameMaxLength) {
      issues[field] = { kind: 'tooLong', max: PACK_LIMITS.nameMaxLength };
    } else if (seen.includes(value)) {
      issues[field] = { kind: 'duplicate' };
    } else if (key(value) === key(own.slug) || key(value) === key(plainLine(own.name))) {
      issues[field] = { kind: 'replacesItself' };
    }
    seen.push(value);
  });
  if (Object.keys(issues).length > 0) {
    return { ok: false, issues };
  }
  return { ok: true, replaces: seen.length === 0 ? {} : { replaces: seen } };
}
