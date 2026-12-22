import { describe, expect, it } from 'vitest';
import { assignPrepared, preparedCount, preparingLines, type PreparingLine } from './preparedCount';

describe('preparedCount', () => {
  it('is null for a caster that knows its spells', () => {
    expect(preparedCount(null, 3, 4)).toBeNull();
  });

  it('adds the ability modifier and the class level', () => {
    expect(preparedCount('abilityPlusLevel', 3, 4)).toBe(7);
  });

  it('adds half the class level, rounded down', () => {
    expect(preparedCount('abilityPlusHalfLevel', 2, 5)).toBe(4);
  });

  it('is at least one spell', () => {
    expect(preparedCount('abilityPlusLevel', -2, 1)).toBe(1);
    expect(preparedCount('abilityPlusHalfLevel', -1, 2)).toBe(1);
  });
});

describe('assignPrepared', () => {
  const cleric = { key: 'cleric', max: 2 };
  const druid = { key: 'druid', max: 3 };
  const candidate = (id: string, classes: string[], countsFor: string | null = null) => ({ id, classes, countsFor });
  const counts = (assigned: Map<string, string>) =>
    [...assigned.values()].reduce<Record<string, number>>((all, key) => ({ ...all, [key]: (all[key] ?? 0) + 1 }), {});

  it('counts a spell on one list for that class', () => {
    expect(assignPrepared([cleric, druid], [candidate('bless', ['cleric']), candidate('goodberry', ['druid'])])).toEqual(
      new Map([
        ['bless', 'cleric'],
        ['goodberry', 'druid'],
      ]),
    );
  });

  it('counts a shared spell once, for the class with the most room left', () => {
    const assigned = assignPrepared([cleric, druid], [candidate('bless', ['cleric']), candidate('cure-wounds', ['cleric', 'druid'])]);
    expect(assigned.get('cure-wounds')).toBe('druid');
    expect(counts(assigned)).toEqual({ cleric: 1, druid: 1 });
  });

  it('gives a shared spell to the earlier class when both have the same room', () => {
    expect(assignPrepared([cleric, { key: 'druid', max: 2 }], [candidate('cure-wounds', ['druid', 'cleric'])]).get('cure-wounds')).toBe('cleric');
  });

  it('places shared spells one by one, and counts what no class has room for toward the first class', () => {
    const shared = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => candidate(id, ['cleric', 'druid']));
    expect(counts(assignPrepared([cleric, druid], shared))).toEqual({ cleric: 4, druid: 3 });
    expect(counts(assignPrepared([cleric, druid], [candidate('x', ['druid']), candidate('y', ['druid']), candidate('z', ['druid']), candidate('s', ['cleric', 'druid'])]))).toEqual({
      cleric: 1,
      druid: 3,
    });
  });

  it('fills the exclusive spells before placing the shared ones', () => {
    const assigned = assignPrepared([cleric, druid], [candidate('s', ['cleric', 'druid']), candidate('x', ['druid']), candidate('y', ['druid']), candidate('z', ['druid'])]);
    expect(assigned.get('s')).toBe('cleric');
  });

  it('counts a shared spell for the class picked for it, even past its maximum', () => {
    const assigned = assignPrepared(
      [cleric, druid],
      [candidate('a', ['cleric']), candidate('b', ['cleric']), candidate('cure-wounds', ['cleric', 'druid'], 'cleric')],
    );
    expect(assigned.get('cure-wounds')).toBe('cleric');
    expect(counts(assigned)).toEqual({ cleric: 3 });
  });

  it('leaves a picked class whose list lacks the spell to the rules', () => {
    expect(assignPrepared([cleric, druid], [candidate('goodberry', ['druid'], 'cleric')]).get('goodberry')).toBe('druid');
    expect(assignPrepared([cleric, druid], [candidate('cure-wounds', ['cleric', 'druid'], 'wizard')]).get('cure-wounds')).toBe('druid');
  });

  it('leaves out a spell on no list of a preparing class', () => {
    expect(assignPrepared([cleric, druid], [candidate('fireball', []), candidate('shield', ['wizard'])])).toEqual(new Map());
  });
});

describe('preparingLines', () => {
  const cleric = { key: 'cleric', upTo: 3, ownSource: 'cleric#spellsKnown', book: null };
  const wizard = { key: 'wizard', upTo: 2, ownSource: 'wizard#spellsKnown', book: new Set(['wizard#spellsKnown:shield']) };
  const keys = (lines: readonly PreparingLine[], spell: { id: string; source: string | null; level: number }, onList: (line: PreparingLine) => boolean = () => true) =>
    preparingLines(lines, spell, onList).map((line) => line.key);
  const shield = { id: 'wizard#spellsKnown:shield', source: 'wizard#spellsKnown', level: 1 };

  it('gives a spell the player added only to whole-list classes, and a spellbook spell to its class', () => {
    expect(keys([cleric, wizard], { id: 'row-a', source: null, level: 1 })).toEqual(['cleric']);
    expect(keys([cleric, wizard], { id: 'list:a', source: null, level: 1 })).toEqual(['cleric']);
    expect(keys([cleric, wizard], shield, (line) => line.key === 'wizard')).toEqual(['wizard']);
  });

  it('gives a spellbook spell also to a whole-list class whose list has it up to its level, never another sourced spell', () => {
    expect(keys([cleric, wizard], shield)).toEqual(['cleric', 'wizard']);
    expect(keys([{ ...cleric, upTo: 0 }, wizard], shield)).toEqual(['wizard']);
    expect(keys([cleric, wizard], { id: 'feat#spell:bless', source: 'feat#spell', level: 1 })).toEqual([]);
  });

  it('gives a spell a feature adds to the book to its class and to a whole-list class whose list has it', () => {
    const wickLore = { id: 'lantern#5:remove-curse', source: 'lantern#5', level: 3 };
    const lanternWizard = { ...wizard, upTo: 3, book: new Set([wickLore.id]) };
    expect(keys([cleric, lanternWizard], wickLore)).toEqual(['cleric', 'wizard']);
    expect(keys([cleric, wizard], wickLore)).toEqual([]);
  });

  it('gives a hand-added spell to the spellbook class when no whole-list class can prepare it, never a list spell', () => {
    expect(keys([wizard], { id: 'row-a', source: null, level: 1 })).toEqual(['wizard']);
    expect(keys([{ ...cleric, upTo: 1 }, wizard], { id: 'row-a', source: null, level: 2 })).toEqual(['wizard']);
    expect(keys([{ ...cleric, upTo: 1 }, wizard], { id: 'list:a', source: null, level: 2 })).toEqual([]);
  });

  it('leaves out a class whose highest level is below the spell', () => {
    expect(keys([cleric, wizard], { id: 'row-a', source: null, level: 4 })).toEqual([]);
    expect(keys([{ ...cleric, upTo: 2 }, wizard], { ...shield, level: 3 })).toEqual([]);
  });
});
