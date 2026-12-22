import { useMemo } from 'react';
import type { SpellEntry } from '@/domain/pack';
import type { Spell } from '@/domain/play';
import { useLoaded } from '@/hooks/useLoaded';
import { coreProblem } from '@/library/libraryView';
import { loadLibrary } from '@/platform/storage/packs';
import { spellDetails, type SpellDetails } from './spellDetails';

export type EntryOf = (spell: Spell) => SpellEntry | null;

export interface ManualSpellEntries {
  entryOf: EntryOf;
  // The same details for an entry while the library stays loaded.
  detailsOf: (spell: Spell) => SpellDetails | null;
  loading: boolean;
}

// A manual sheet has no rules to read its library spells from, so it looks them up in the whole library, as the spell
// dialog's library text does.
export function useManualSpellEntries(manual: boolean): ManualSpellEntries {
  const library = useLoaded(
    manual ? 'all' : 'none',
    async () => (manual ? loadLibrary() : null),
    (loaded) => (loaded === null ? null : coreProblem(loaded)),
  );
  const loaded = library.status === 'ready' ? library.value : null;
  const loading = manual && library.status === 'loading';
  return useMemo(() => {
    const spells = new Map((loaded?.entries ?? []).flatMap((entry) => (entry.type === 'spell' ? [[entry.id, entry.entry] as const] : [])));
    const details = new Map<SpellEntry, SpellDetails>();
    const entryOf: EntryOf = (spell) => (spell.libraryRef === null ? null : (spells.get(spell.libraryRef.entryId) ?? null));
    return {
      entryOf,
      detailsOf: (spell) => {
        const entry = entryOf(spell);
        if (entry === null) {
          return null;
        }
        const read = details.get(entry) ?? spellDetails(entry, null);
        details.set(entry, read);
        return read;
      },
      loading,
    };
  }, [loaded, loading]);
}
