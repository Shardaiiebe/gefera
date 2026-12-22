import { describe, expect, it, vi } from 'vitest';
import type { RollLabel, RollOutcome } from '@/rules/dice';
import { addToHistory, HISTORY_LIMIT, readHistory, serverHistory, subscribeHistory, withRoll, type HistoryEntry } from './rollHistory';

function outcome(total: number): RollOutcome {
  return { parts: [], total, natural: null, critical: false };
}

const LABEL: RollLabel = { kind: 'attack', name: 'Longsword', copy: null };

function entries(count: number): HistoryEntry[] {
  return Array.from({ length: count }, (_, index) => ({ id: index + 1, label: null, outcome: outcome(index + 1) }));
}

describe('withRoll', () => {
  it('puts the newest roll first', () => {
    const history = withRoll(entries(2), { id: 3, label: null, outcome: outcome(3) });
    expect(history.map((entry) => entry.id)).toEqual([3, 1, 2]);
  });

  it(`keeps the last ${String(HISTORY_LIMIT)} rolls`, () => {
    const full = withRoll([], { id: 0, label: null, outcome: outcome(0) });
    const history = entries(HISTORY_LIMIT).reduce(withRoll, full);
    expect(history).toHaveLength(HISTORY_LIMIT);
    expect(history[0]?.id).toBe(HISTORY_LIMIT);
    expect(history.some((entry) => entry.id === 0)).toBe(false);
  });
});

describe('the session history', () => {
  it('adds rolls newest first with their own ids and labels and tells the listeners', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeHistory(listener);
    addToHistory(null, outcome(7));
    addToHistory(LABEL, outcome(12));
    unsubscribe();
    addToHistory(null, outcome(3));
    expect(listener).toHaveBeenCalledTimes(2);
    expect(readHistory().map((entry) => entry.outcome.total)).toEqual([3, 12, 7]);
    expect(readHistory().map((entry) => entry.label)).toEqual([null, LABEL, null]);
    expect(new Set(readHistory().map((entry) => entry.id)).size).toBe(3);
  });

  it('gives the same empty value on the server every time', () => {
    expect(serverHistory()).toBe(serverHistory());
    expect(serverHistory()).toEqual([]);
  });
});
