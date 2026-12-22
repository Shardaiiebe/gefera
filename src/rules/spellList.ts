import type { Effect } from '@/domain/effects';
import { slugOf, type Library } from '@/domain/library';
import type { LibraryEntry } from '@/domain/pack';

type SpellListEffect = Extract<Effect, { kind: 'spellList' }>;

// A class's spell list: its own class list first, then the class lists and the spells its spellList effects add.
export interface SpellList {
  classes: string[];
  spells: string[];
}

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

// Spells the library lacks are left out quietly: a list may name spells of books the campaign doesn't use.
export function spellListOf(classList: string, effects: readonly SpellListEffect[], inLibrary: (slug: string) => boolean): SpellList {
  return {
    classes: unique([classList, ...effects.flatMap((effect) => effect.lists ?? [])]),
    spells: unique(effects.flatMap((effect) => effect.spells ?? [])).filter(inLibrary),
  };
}

// A class entry and its own top-level features expand its list itself (Tasha's p. 75: Additional Wizard Spells;
// p. 12: the artificer's list), so they reach every caster and every pick from that list, an
// Eldritch Knight or Artificer Initiate too, unless the character struck the feature.
export function listAdditions(
  classList: string,
  effects: readonly SpellListEffect[],
  library: Pick<Library, 'bySlug' | 'featuresOf'>,
  struck: (entryId: string) => boolean,
): SpellListEffect[] {
  return unique([classList, ...effects.flatMap((effect) => effect.lists ?? [])])
    .flatMap((slug) => [
      ...(library.bySlug('class', slug)?.entry.effects ?? []),
      ...library
        .featuresOf({ type: 'class', slug })
        .filter((feature) => feature.entry.parent === null && !struck(feature.id))
        .flatMap((feature) => feature.entry.effects),
    ])
    .filter((effect): effect is SpellListEffect => effect.kind === 'spellList');
}

export function onSpellList(list: SpellList, entry: LibraryEntry): boolean {
  return entry.type === 'spell' && (entry.entry.classes.some((name) => list.classes.includes(name)) || list.spells.includes(slugOf(entry)));
}

// A choice from a class's list offers the widened list only when the class making the choice casts from that list: Divine
// Magic counts only when the sorcerer learns a spell through its own spellcasting (Xanathar's p. 50), not for a
// feat. Any other choice offers the class list with what the class's features add to the list itself.
export function widenedList(
  lists: { spellcasting: readonly { key: string; list: SpellList | null }[]; classLists: Readonly<Record<string, SpellList>> },
  classId: string | null,
  classList: string,
): SpellList {
  const own = lists.spellcasting.find((line) => line.key === classId)?.list;
  return own?.classes[0] === classList ? own : (lists.classLists[classList] ?? { classes: [classList], spells: [] });
}

export function spellListsOf(lines: readonly { list: SpellList | null }[]): SpellList[] {
  return lines.flatMap((line) => (line.list === null ? [] : [line.list]));
}

export function mergedSpellLists(lists: readonly SpellList[]): SpellList {
  return { classes: unique(lists.flatMap((list) => list.classes)), spells: unique(lists.flatMap((list) => list.spells)) };
}
