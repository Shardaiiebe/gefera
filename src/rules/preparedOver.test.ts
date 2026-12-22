import { describe, expect, it } from 'vitest';
import { classesOver, preparedOver } from './preparedOver';

const line = (key: string, have: number, max: number) => ({ key, name: key, prepared: { have, max } });
const sheet = (...lines: ReturnType<typeof line>[]) => ({ spellcasting: lines });

describe('preparedOver', () => {
  it('names a class a change takes over its maximum', () => {
    expect(preparedOver(sheet(line('Cleric', 8, 8)), sheet(line('Cleric', 9, 8)))).toEqual([{ key: 'Cleric', name: 'Cleric', have: 9, max: 8 }]);
  });

  it('names a class already over when the change prepares one more', () => {
    expect(preparedOver(sheet(line('Cleric', 9, 8)), sheet(line('Cleric', 10, 8)))).toEqual([{ key: 'Cleric', name: 'Cleric', have: 10, max: 8 }]);
  });

  it('names nothing when a class over its maximum goes down or stays', () => {
    expect(preparedOver(sheet(line('Cleric', 10, 8)), sheet(line('Cleric', 9, 8)))).toEqual([]);
    expect(preparedOver(sheet(line('Cleric', 9, 8)), sheet(line('Cleric', 9, 8)))).toEqual([]);
  });

  it('names nothing up to the maximum, and only the class that went over', () => {
    expect(preparedOver(sheet(line('Cleric', 7, 8)), sheet(line('Cleric', 8, 8)))).toEqual([]);
    expect(preparedOver(sheet(line('Cleric', 9, 8), line('Druid', 2, 4)), sheet(line('Cleric', 9, 8), line('Druid', 5, 4)))).toEqual([
      { key: 'Druid', name: 'Druid', have: 5, max: 4 },
    ]);
  });

  it('counts a class new to the sheet from nothing, and leaves out lines without a prepared count', () => {
    expect(preparedOver(sheet(), sheet(line('Druid', 2, 1)))).toEqual([{ key: 'Druid', name: 'Druid', have: 2, max: 1 }]);
    expect(preparedOver(sheet(), { spellcasting: [{ key: 'Sorcerer', name: 'Sorcerer', prepared: null }] })).toEqual([]);
  });
});

describe('classesOver', () => {
  it('names every class over its maximum, whether a change raised it or not', () => {
    expect(classesOver(sheet(line('Cleric', 9, 8), line('Druid', 4, 4)))).toEqual([{ key: 'Cleric', name: 'Cleric', have: 9, max: 8 }]);
    expect(classesOver(sheet(line('Cleric', 10, 8), line('Druid', 5, 4)))).toEqual([
      { key: 'Cleric', name: 'Cleric', have: 10, max: 8 },
      { key: 'Druid', name: 'Druid', have: 5, max: 4 },
    ]);
  });

  it('names nothing at or under the maximum, and leaves out lines without a prepared count', () => {
    expect(classesOver(sheet(line('Cleric', 8, 8)))).toEqual([]);
    expect(classesOver({ spellcasting: [{ key: 'Sorcerer', name: 'Sorcerer', prepared: null }] })).toEqual([]);
  });
});
