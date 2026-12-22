import { describe, expect, it } from 'vitest';
import { stepsFromTable, tableFromSteps } from '../levelSteps';
import { parseLevelSteps, stepFormsFrom } from './levelSteps';

const BARD_CANTRIPS = [2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4];
const RUNEGUARD_CANTRIPS = [0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3];

describe('level steps', () => {
  it('collapse a table of 20 into the levels where the count changes', () => {
    expect(stepsFromTable(BARD_CANTRIPS)).toEqual([
      { level: 1, value: 2 },
      { level: 4, value: 3 },
      { level: 10, value: 4 },
    ]);
    expect(stepsFromTable(RUNEGUARD_CANTRIPS)).toEqual([
      { level: 3, value: 1 },
      { level: 7, value: 2 },
      { level: 17, value: 3 },
    ]);
    expect(stepsFromTable(Array.from({ length: 20 }, () => 0))).toEqual([]);
  });

  it('fill a table of 20 from steps in any order, with 0 before the first', () => {
    expect(tableFromSteps([{ level: 17, value: 3 }, { level: 3, value: 1 }, { level: 7, value: 2 }])).toEqual(RUNEGUARD_CANTRIPS);
    expect(tableFromSteps([])).toHaveLength(20);
    expect(tableFromSteps([{ level: 20, value: 5 }]).at(-1)).toBe(5);
  });

  it('round trip every table, a count going down too', () => {
    const odd = [1, 1, 4, 4, 2, 2, 2, 9, 9, 9, 9, 9, 0, 0, 3, 3, 3, 3, 3, 7];
    for (const table of [BARD_CANTRIPS, RUNEGUARD_CANTRIPS, odd]) {
      expect(tableFromSteps(stepsFromTable(table))).toEqual(table);
    }
  });

  it('parse form rows into a table of 20, leaving empty rows out', () => {
    expect(parseLevelSteps(stepFormsFrom(BARD_CANTRIPS), 'cantrips')).toEqual({ ok: true, table: BARD_CANTRIPS });
    expect(
      parseLevelSteps(
        [
          { level: ' 17 ', value: '3' },
          { level: '', value: '' },
          { level: '3', value: '1' },
          { level: '7', value: '2' },
        ],
        'known',
      ),
    ).toEqual({ ok: true, table: RUNEGUARD_CANTRIPS });
  });

  it('give no table for no rows or only zeros', () => {
    expect(parseLevelSteps([], 'cantrips')).toEqual({ ok: true, table: null });
    expect(parseLevelSteps([{ level: '1', value: '0' }], 'cantrips')).toEqual({ ok: true, table: null });
    expect(stepFormsFrom(null)).toEqual([]);
    expect(stepFormsFrom(tableFromSteps([]))).toEqual([{ level: '1', value: '0' }]);
  });

  it('refuse levels outside 1 to 20, counts outside 0 to 99 and a level twice, by row', () => {
    expect(
      parseLevelSteps(
        [
          { level: '0', value: '2' },
          { level: '4', value: '100' },
          { level: '5', value: '1' },
          { level: '5', value: '2' },
          { level: '6', value: '' },
        ],
        'known',
      ),
    ).toEqual({
      ok: false,
      issues: {
        'known.0.level': { kind: 'range', min: 1, max: 20 },
        'known.1.value': { kind: 'range', min: 0, max: 99 },
        'known.3.level': { kind: 'duplicate' },
        'known.4.value': { kind: 'range', min: 0, max: 99 },
      },
    });
  });
});
