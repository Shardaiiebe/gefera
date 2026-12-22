import type { TFunction } from 'i18next';
import type { Levelling } from '@/domain/campaign';
import type { Character } from '@/domain/character';
import type { Companion } from '@/domain/companion';
import type { Item } from '@/domain/inventory';
import type { Library } from '@/domain/library';
import type { Note } from '@/domain/note';
import type { NamedPack } from '@/library/libraryView';
import { derive, type Sheet } from '@/rules/derive';
import { withoutLapsedRows } from '@/rules/lapsedRows';
import { materializeWithSheet } from '@/rules/materialize';
import { printedCompanions, type PrintedCompanion } from './printedCompanions';
import type { PrintPageId } from './sheetModel';

// `sheet` is null for a manual character, which prints its stored fields as the screen shows them. `library` gives the
// spells their facts and the details pages their text; without it those stay blank. `packs` name the details' sources.
// `character` must be the materialised character for the same library and items as `sheet`: build both with printInputOf,
// which takes the character out of every state, so a rage or Bladesong never prints into the totals. Its companions are
// read against the character in its states, as their own pages read them.
export interface PrintInput {
  character: Character;
  items: readonly Item[];
  notes: readonly Note[];
  companions: readonly PrintedCompanion[];
  sheet: Sheet | null;
  library: Library | null;
  packs: readonly NamedPack[];
  levelling: Levelling;
  t: TFunction;
}

export type PrintSource = Omit<PrintInput, 'sheet' | 'companions'> & { companions: readonly Companion[] };

// The rows of picks whose requirement fails stay stored but don't print.
export function printInputOf(source: PrintSource): PrintInput {
  const { character, library, items } = source;
  if (library === null) {
    return { ...source, companions: printedCompanions(character, null, null, source.companions), sheet: null };
  }
  const { character: materialized, sheet } = materializeWithSheet({ ...character, states: [] }, library, items);
  const inStates = character.build === null || source.companions.length === 0 ? null : derive({ ...character, build: character.build }, library, items);
  return {
    ...source,
    companions: printedCompanions(character, inStates, library, source.companions),
    sheet,
    character: sheet === null ? materialized : withoutLapsedRows(materialized, sheet.lapsedRows),
  };
}

export interface PrintOptions {
  pages: readonly PrintPageId[];
}
