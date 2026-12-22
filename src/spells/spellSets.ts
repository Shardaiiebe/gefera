import { CHARACTER_LIMITS, type SpellSet } from '@/domain/character';
import { parseTextField, type FieldResult } from '@/domain/characterInput';
import type { Spell } from '@/domain/play';
import { hasPreparedToggle } from './spellView';

const nameKey = (name: string) => name.trim().toLocaleLowerCase('en');

// The levelled spells the player prepares, which a set holds.
export function preparedSpellIds(spells: readonly Spell[]): string[] {
  return spells.filter((spell) => hasPreparedToggle(spell) && spell.prepared).map((spell) => spell.id);
}

export function canAddSet(sets: readonly SpellSet[]): boolean {
  return sets.length < CHARACTER_LIMITS.spellSetsMax;
}

export function fitsInSet(spellIds: readonly string[]): boolean {
  return spellIds.length <= CHARACTER_LIMITS.spellSetIdsMax;
}

export function parseSetName(text: string): FieldResult<string> {
  const parsed = parseTextField(text, CHARACTER_LIMITS.spellSetNameMaxLength);
  return parsed.ok && parsed.value === '' ? { ok: false, issue: { kind: 'empty' } } : parsed;
}

export function setNamed(sets: readonly SpellSet[], name: string, except: string | null = null): SpellSet | undefined {
  return sets.find((set) => set.id !== except && nameKey(set.name) === nameKey(name));
}

// A set with the same name takes the new spells; otherwise the set is added at the end.
export function savedSet(sets: readonly SpellSet[], name: string, spellIds: readonly string[], id: string): SpellSet[] {
  const same = setNamed(sets, name);
  return same === undefined
    ? [...sets, { id, name, spellIds: [...spellIds] }]
    : sets.map((set) => (set === same ? { ...set, spellIds: [...spellIds] } : set));
}

export function renamedSet(sets: readonly SpellSet[], id: string, name: string): SpellSet[] {
  return sets.map((set) => (set.id === id ? { ...set, name } : set));
}

export function withoutSet(sets: readonly SpellSet[], id: string): SpellSet[] {
  return sets.filter((set) => set.id !== id);
}
