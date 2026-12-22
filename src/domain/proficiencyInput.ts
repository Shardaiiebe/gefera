import { proficiencyWords } from '@/rules/proficiencyMatch';
import { CHARACTER_LIMITS, type ToolProficiency } from './character';
import { parseTextField, type FieldResult } from './characterInput';
import { WEAPON_CLASSES, type WeaponClass } from './effects';

export interface EntryRow<T> {
  key: number;
  value: T;
}

export interface EntryRows<T> {
  rows: readonly EntryRow<T>[];
  nextKey: number;
}

export const BLANK_TOOL: ToolProficiency = { name: '', proficiency: 'proficient', ability: null };

export function parseProficiencyEntry(text: string): FieldResult<string> {
  return parseTextField(text, CHARACTER_LIMITS.proficiencyEntryMaxLength);
}

// An entry the player adds is refused while a pick that isn't working grants that name, since the list hides it then.
export function parseExtraEntry(text: string, lapsedSource: (name: string) => string | null): FieldResult<string> {
  const parsed = parseProficiencyEntry(text);
  const source = parsed.ok ? lapsedSource(parsed.value) : null;
  return !parsed.ok || source === null ? parsed : { ok: false, issue: { kind: 'lapsedGrant', name: parsed.value, source } };
}

export function entryRowsFrom<T>(values: readonly T[]): EntryRows<T> {
  return { rows: values.map((value, key) => ({ key, value })), nextKey: values.length };
}

export function canAddEntryRow(state: EntryRows<unknown>): boolean {
  return state.rows.length < CHARACTER_LIMITS.proficiencyEntriesMax;
}

export function addEntryRow<T>(state: EntryRows<T>, blank: T): EntryRows<T> {
  return canAddEntryRow(state)
    ? { rows: [...state.rows, { key: state.nextKey, value: blank }], nextKey: state.nextKey + 1 }
    : state;
}

export function removeEntryRow<T>(state: EntryRows<T>, key: number): EntryRows<T> {
  return { ...state, rows: state.rows.filter((row) => row.key !== key) };
}

export function changeEntryRow<T>(state: EntryRows<T>, key: number, edit: (value: T) => T): EntryRows<T> {
  return { ...state, rows: state.rows.map((row) => (row.key === key ? { key, value: edit(row.value) } : row)) };
}

export function listEntries(state: EntryRows<string>): string[] {
  return state.rows.map((row) => row.value).filter((value) => value !== '');
}

export function toolEntries(state: EntryRows<ToolProficiency>): ToolProficiency[] {
  return state.rows.filter((row) => row.value.name !== '').map((row) => ({ ...row.value }));
}

export const WEAPON_GROUP_ENTRIES: Readonly<Record<WeaponClass, string>> = {
  simple: 'Simple weapons',
  martial: 'Martial weapons',
};

export function weaponGroupsToAdd(entries: readonly string[]): WeaponClass[] {
  const held = new Set(entries.map(proficiencyWords));
  return WEAPON_CLASSES.filter(
    (group) => !held.has(proficiencyWords(group)) && !held.has(proficiencyWords(WEAPON_GROUP_ENTRIES[group])),
  );
}
