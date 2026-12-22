import type { RollLabel, RollOutcome } from '@/rules/dice';

export const HISTORY_LIMIT = 20;

// `label` is null for a roll from the dice tray.
export interface HistoryEntry {
  id: number;
  label: RollLabel | null;
  outcome: RollOutcome;
}

export function withRoll(history: readonly HistoryEntry[], entry: HistoryEntry): readonly HistoryEntry[] {
  return [entry, ...history].slice(0, HISTORY_LIMIT);
}

// The app session's rolls live in memory only: never stored, never in backups.
const NO_HISTORY: readonly HistoryEntry[] = [];
let history = NO_HISTORY;
let nextId = 1;
const listeners = new Set<() => void>();

export function readHistory(): readonly HistoryEntry[] {
  return history;
}

export function serverHistory(): readonly HistoryEntry[] {
  return NO_HISTORY;
}

export function addToHistory(label: RollLabel | null, outcome: RollOutcome): HistoryEntry {
  const entry = { id: nextId++, label, outcome };
  history = withRoll(history, entry);
  for (const listener of listeners) {
    listener();
  }
  return entry;
}

export function subscribeHistory(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
