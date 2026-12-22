import { useCallback, useSyncExternalStore } from 'react';
import { EMPTY_FILTERS, type SpellFilters } from './spellFilter';

// Each character's spell list filters live in memory until the app closes: never stored, never in backups.
const filtersById = new Map<string, SpellFilters>();
const listeners = new Set<() => void>();

export function readSpellFilters(characterId: string): SpellFilters {
  return filtersById.get(characterId) ?? EMPTY_FILTERS;
}

export function writeSpellFilters(characterId: string, filters: SpellFilters) {
  filtersById.set(characterId, filters);
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeSpellFilters(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function serverFilters(): SpellFilters {
  return EMPTY_FILTERS;
}

export function useSpellFilters(characterId: string): [SpellFilters, (change: (filters: SpellFilters) => SpellFilters) => void] {
  const filters = useSyncExternalStore(
    subscribeSpellFilters,
    () => readSpellFilters(characterId),
    serverFilters,
  );
  const update = useCallback(
    (change: (filters: SpellFilters) => SpellFilters) => {
      writeSpellFilters(characterId, change(readSpellFilters(characterId)));
    },
    [characterId],
  );
  return [filters, update];
}
