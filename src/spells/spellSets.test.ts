import { describe, expect, it } from 'vitest';
import { CHARACTER_LIMITS, type SpellSet } from '@/domain/character';
import { listSpellId } from '@/domain/listSpells';
import type { Spell } from '@/domain/play';
import { canAddSet, fitsInSet, parseSetName, preparedSpellIds, renamedSet, savedSet, setNamed, withoutSet } from './spellSets';

function spell(id: string, level: number, prepared: boolean, alwaysPrepared = false): Spell {
  return { id, name: id, level, prepared, alwaysPrepared, concentration: false, ritual: false, notes: '', libraryRef: null, source: null, countsFor: null };
}

const morning: SpellSet = { id: 'a', name: 'Morning', spellIds: ['bless'] };
const night: SpellSet = { id: 'b', name: 'Night', spellIds: [] };

describe('spell sets', () => {
  it('hold the prepared levelled spells that are not always prepared', () => {
    expect(
      preparedSpellIds([spell('guidance', 0, true), spell('bless', 1, true), spell('sleep', 1, false), spell('mirror', 2, true, true)]),
    ).toEqual(['bless']);
  });

  it('hold a prepared list spell by its list id', () => {
    expect(preparedSpellIds([spell(listSpellId('bless'), 1, true), spell('sleep', 1, true)])).toEqual(['list:bless', 'sleep']);
  });

  it('take a trimmed name and refuse an empty one', () => {
    expect(parseSetName('  Dungeon ')).toEqual({ ok: true, value: 'Dungeon' });
    expect(parseSetName(' ')).toEqual({ ok: false, issue: { kind: 'empty' } });
    expect(parseSetName('x'.repeat(CHARACTER_LIMITS.spellSetNameMaxLength + 1)).ok).toBe(false);
  });

  it('replace the spells of a set with the same name in any case, else add one', () => {
    expect(savedSet([morning, night], 'morning ', ['sleep'], 'new')).toEqual([{ ...morning, spellIds: ['sleep'] }, night]);
    expect(savedSet([morning], 'Dungeon', ['sleep'], 'new')).toEqual([morning, { id: 'new', name: 'Dungeon', spellIds: ['sleep'] }]);
    expect(setNamed([morning, night], 'NIGHT', 'b')).toBeUndefined();
    expect(setNamed([morning, night], 'NIGHT')).toBe(night);
  });

  it('rename, delete and keep to their limits', () => {
    expect(renamedSet([morning, night], 'b', 'Dusk')).toEqual([morning, { ...night, name: 'Dusk' }]);
    expect(withoutSet([morning, night], 'a')).toEqual([night]);
    expect(canAddSet(Array.from({ length: CHARACTER_LIMITS.spellSetsMax }, () => night))).toBe(false);
    expect(canAddSet([morning])).toBe(true);
    expect(fitsInSet(Array.from({ length: CHARACTER_LIMITS.spellSetIdsMax + 1 }, String))).toBe(false);
  });
});
