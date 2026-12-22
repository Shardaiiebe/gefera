import { describe, expect, it } from 'vitest';
import {
  firstRegainIssue,
  parseRegainForm,
  parseRoll,
  pickedSoFar,
  regainFieldRange,
  regainFields,
  withoutRegainIssue,
} from './regainInput';

// A wizard with two level 1 slots and one level 2 slot spent, and a level 3 slot bought for 5 points.
const fields = regainFields([
  { level: 1, spent: 2, price: null },
  { level: 2, spent: 1, price: null },
]);

describe('regainFields', () => {
  it('asks per level up to what is spent, and up to the extra slot limit for a bought slot', () => {
    expect(fields).toEqual([
      { key: 'level:1', level: 1, spent: 2, max: 2 },
      { key: 'level:2', level: 2, spent: 1, max: 1 },
    ]);
    const [bought] = regainFields([{ level: 3, spent: 0, price: 5 }]);
    expect(bought === undefined ? null : regainFieldRange(bought)).toEqual({ min: 0, max: 9 });
  });
});

describe('parseRegainForm', () => {
  it('counts an empty field as 0', () => {
    expect(parseRegainForm(fields, {})).toEqual({ ok: true, slots: { 1: 0, 2: 0 } });
    expect(parseRegainForm(fields, { 'level:1': ' ', 'level:2': '1' })).toEqual({ ok: true, slots: { 1: 0, 2: 1 } });
  });

  it('refuses more than is spent, a negative and a non-number, each under its own field', () => {
    expect(parseRegainForm(fields, { 'level:1': '3', 'level:2': '-1' })).toEqual({
      ok: false,
      issues: { 'level:1': { kind: 'range', min: 0, max: 2 }, 'level:2': { kind: 'range', min: 0, max: 1 } },
    });
    expect(parseRegainForm(fields, { 'level:2': 'one' })).toEqual({ ok: false, issues: { 'level:2': { kind: 'range', min: 0, max: 1 } } });
  });
});

describe('pickedSoFar', () => {
  it('sums the slot levels or the slots picked, leaving out a field that is not valid', () => {
    expect(pickedSoFar(fields, { 'level:1': '1', 'level:2': '1' }, 'level')).toBe(3);
    expect(pickedSoFar(fields, { 'level:1': '2', 'level:2': '1' }, 'slot')).toBe(3);
    expect(pickedSoFar(fields, { 'level:1': '5', 'level:2': '1' }, 'level')).toBe(2);
    expect(pickedSoFar(fields, {}, 'level')).toBe(0);
  });
});

describe('parseRoll', () => {
  it('takes a d3 roll from 1 to 3, and refuses an empty field', () => {
    expect([1, 2, 3].map((roll) => parseRoll(String(roll), 3))).toEqual([
      { ok: true, value: 1 },
      { ok: true, value: 2 },
      { ok: true, value: 3 },
    ]);
    const issue = { ok: false, issue: { kind: 'range', min: 1, max: 3 } };
    expect([parseRoll('0', 3), parseRoll('4', 3), parseRoll('', 3)]).toEqual([issue, issue, issue]);
  });
});

describe('regain issues', () => {
  it('finds the first field with an issue and clears one', () => {
    const issues = { 'level:2': { kind: 'range', min: 0, max: 1 } } as const;
    expect(firstRegainIssue(fields, issues)).toBe('level:2');
    expect(firstRegainIssue(fields, withoutRegainIssue(issues, 'level:2'))).toBeUndefined();
  });
});
