import type { Character } from '@/domain/character';
import { slugOfId } from '@/domain/library';
import type { LibraryRef } from '@/domain/pack';
import type { DerivedSpell, LapsedRows } from './derive';
import { choiceKeyParts, type SheetSource } from './deriveSources';

export const NO_LAPSED_ROWS: LapsedRows = { resources: new Set(), spells: new Set(), states: new Set() };

// The stored rows the sheet shows: those a lapsed pick would give stay stored but out of sight.
export function shownRows<T extends { id: string }>(rows: readonly T[], lapsed: ReadonlySet<string>): T[] {
  return rows.filter((row) => !lapsed.has(row.id));
}

export function withoutLapsedRows(character: Character, lapsed: LapsedRows): Character {
  return {
    ...character,
    resources: shownRows(character.resources, lapsed.resources),
    spells: shownRows(character.spells, lapsed.spells),
    states: character.states.filter((state) => !lapsed.states.has(state)),
    statePicks: Object.fromEntries(Object.entries(character.statePicks).filter(([state]) => !lapsed.states.has(state))),
  };
}

// The spells of `full` (the sheet with every pick working) that lapsed, by slug, named after the lapsed entry whose
// grant gives each, as the lapsed list grants are.
export function lapsedSpellGrants(
  full: readonly DerivedSpell[],
  lapsedIds: ReadonlySet<string>,
  lapsedEntries: readonly { id: string; entry: { name: string } }[],
): Map<string, SheetSource> {
  const names = new Map(lapsedEntries.map((lapsed) => [lapsed.id, lapsed.entry.name]));
  return new Map(
    full
      .filter((spell) => lapsedIds.has(spell.id))
      .map((spell) => {
        const { entryId } = choiceKeyParts(spell.source);
        const name = names.get(entryId);
        return [spell.slug, name === undefined ? spell.from : { id: entryId, name, level: null }];
      }),
  );
}

// The lapsed entry that would give the library spell `ref` names, matched by slug as held spells are; null for a
// hand-made spell.
export function lapsedSpellOf(grants: ReadonlyMap<string, SheetSource>, ref: LibraryRef | null): SheetSource | null {
  return ref === null ? null : (grants.get(slugOfId(ref.entryId)) ?? null);
}
