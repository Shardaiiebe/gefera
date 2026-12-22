import { describe, expect, it } from 'vitest';
import { stepsFromTable, tableFromSteps } from './levelSteps';

const BRUTAL_CRITICAL = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3];
const SNEAK_ATTACK = ['1d6', '1d6', '2d6', '2d6', '3d6', '3d6', '4d6', '4d6', '5d6', '5d6', '6d6', '6d6', '7d6', '7d6', '8d6', '8d6', '9d6', '9d6', '10d6', '10d6'];

describe('level steps', () => {
  it('fill a table of 20 from steps in any order, with 0 before the first', () => {
    expect(
      tableFromSteps([
        { level: 13, value: 2 },
        { level: 9, value: 1 },
        { level: 17, value: 3 },
      ]),
    ).toEqual(BRUTAL_CRITICAL);
    expect(tableFromSteps([])).toEqual(Array.from({ length: 20 }, () => 0));
    expect(tableFromSteps([{ level: 20, value: 5 }]).at(-1)).toBe(5);
  });

  it('take any value and what comes before the first step', () => {
    expect(tableFromSteps([{ level: 3, value: 'b' }], 'a').slice(0, 4)).toEqual(['a', 'a', 'b', 'b']);
  });

  it('collapse a table into the levels where the value changes', () => {
    expect(stepsFromTable(BRUTAL_CRITICAL)).toEqual([
      { level: 9, value: 1 },
      { level: 13, value: 2 },
      { level: 17, value: 3 },
    ]);
    expect(stepsFromTable(Array.from({ length: 20 }, () => 0))).toEqual([]);
    expect(stepsFromTable(SNEAK_ATTACK, '')[0]).toEqual({ level: 1, value: '1d6' });
  });

  it('read a shorter table, whose last value holds for every level after it', () => {
    expect(stepsFromTable(['1/2', '1/2', '1/2', '1', '1', '1', '2'], '')).toEqual([
      { level: 1, value: '1/2' },
      { level: 4, value: '1' },
      { level: 7, value: '2' },
    ]);
  });

  it('round trip every table, a value going down too', () => {
    const odd = [1, 1, 4, 4, 2, 2, 2, 9, 9, 9, 9, 9, 0, 0, 3, 3, 3, 3, 3, 7];
    for (const table of [BRUTAL_CRITICAL, odd]) {
      expect(tableFromSteps(stepsFromTable(table))).toEqual(table);
    }
    expect(tableFromSteps(stepsFromTable(SNEAK_ATTACK, ''), '')).toEqual(SNEAK_ATTACK);
  });
});
