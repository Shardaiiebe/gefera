import { effectListsOf, type ChoiceSpec, type ClassProgression, type Effect } from './effects';
import { slugOf } from './library';
import type { EntryType, LibraryEntry } from './pack';

export type ChoiceType = ChoiceSpec['type'];

// Where a choice sits: an entry's own effects or a class's level 1 proficiencies, or the proficiencies a class gives
// when multiclassing, whose book choices are `multiclass-skill` and `multiclass-tool`.
export type ChoiceIdStyle = 'entry' | 'multiclass';

// The ids the book packs give a choice of each type (EFFECTS.md, "Choice ids").
export const CHOICE_IDS = {
  skill: 'skills',
  expertise: 'expertise',
  tool: 'tools',
  language: 'languages',
  weapon: 'weapons',
  ability: 'ability',
  feature: 'option',
  feat: 'feat',
  size: 'size',
  spell: 'spell',
} as const satisfies Record<ChoiceType, string>;

export function choiceIdBase(type: ChoiceType, style: ChoiceIdStyle): string {
  return style === 'multiclass' ? `multiclass-${type}` : CHOICE_IDS[type];
}

// The base itself while no other choice has it, else the base with the lowest free number from 2.
export function freeChoiceId(base: string, taken: readonly string[]): string {
  if (!taken.includes(base)) {
    return base;
  }
  let number = 2;
  while (taken.includes(`${base}-${String(number)}`)) {
    number += 1;
  }
  return `${base}-${String(number)}`;
}

export function choiceIdsOf(lists: readonly (readonly Effect[])[]): string[] {
  return lists.flatMap((list) => list.flatMap((effect) => (effect.kind === 'choose' ? [effect.id] : [])));
}

// The ids a new choice must not take, where it sits, and the ids the saved entry holds, which an edit always keeps.
// `resources` and `states`: the ids a new resource or state must not take, none when left out. `sharedKeys`: the
// shared pools the library has, which a new pool must not join. `within`: the state each of the entry's states sits
// inside, by its id. `creatures`: the companions and forms a creature rule may name, "#id" of the entry's own and
// "<slug>#id" of the library's; any when left out. `forms`: of those, the states that pick a creature, which a line's
// own creatures go with; any when left out.
export interface ChoiceIds {
  taken: readonly string[];
  style: ChoiceIdStyle;
  saved: readonly string[];
  resources?: readonly string[];
  states?: readonly string[];
  sharedKeys?: readonly string[];
  within?: Readonly<Record<string, string>>;
  creatures?: readonly string[];
  forms?: readonly string[];
}

// A creature holder: a companion, a state that picks a creature (a form), or a spell's summons. A companion: one a
// line brings up, a companion without a state or a spell's summons.
export type NamedKind = 'resource' | 'state' | 'creature' | 'companion';

// A resource, state or creature holder an effect list declares, which a reference names by its id.
export interface Named {
  id: string;
  name: string;
}

function isForm(effect: Effect): effect is Extract<Effect, { kind: 'state' }> {
  return effect.kind === 'state' && effect.pick?.of.type === 'creature';
}

function formIdsOf(effects: readonly Effect[]): string[] {
  return effects.flatMap((effect) => (isForm(effect) ? [effect.id] : []));
}

function namedIn(effect: Effect, kind: NamedKind): Named[] {
  switch (effect.kind) {
    case 'resource':
      return kind === 'resource' ? [{ id: effect.id, name: effect.name }] : [];
    case 'state':
      return kind === 'state' || (kind === 'creature' && isForm(effect)) ?[{ id: effect.id, name: effect.name }] : [];
    case 'companion':
      return kind === 'creature' || (kind === 'companion' && effect.state === undefined) ? [{ id: effect.id, name: effect.name }] : [];
    default:
      return [];
  }
}

export function namedOf(lists: readonly (readonly Effect[])[], kind: NamedKind): Named[] {
  return lists.flatMap((list) => list.flatMap((effect) => namedIn(effect, kind)));
}

// For a choice among the entry's effect lists as they are now: `saved` stays taken, so a choice deleted since the last
// save keeps its id from a new one, whose picks would otherwise read the old ones. A resource or state only avoids the
// ids the lists hold, so one made again under its old name takes its old id back and the lines naming it find it. A
// state also avoids the companions' ids, which a creature rule names the same way.
export function choiceIdsFor(lists: readonly (readonly Effect[])[], saved: readonly string[], style: ChoiceIdStyle): ChoiceIds {
  const idsOf = (kind: NamedKind) => namedOf(lists, kind).map((named) => named.id);
  const within = Object.fromEntries(
    lists.flatMap((list) => list.flatMap((effect) => (effect.kind === 'state' && effect.within !== undefined ? [[effect.id, effect.within]] : []))),
  );
  const companions = lists.flatMap((list) => list.flatMap((effect) => (effect.kind === 'companion' ? [effect.id] : [])));
  return {
    taken: [...choiceIdsOf(lists), ...saved],
    style,
    saved,
    resources: idsOf('resource'),
    states: [...idsOf('state'), ...companions],
    within,
    creatures: idsOf('creature').map((id) => `#${id}`),
    forms: lists.flatMap(formIdsOf).map((id) => `#${id}`),
  };
}

const ITEM_TYPES: readonly EntryType[] = ['item', 'magic-item'];
const HOLDER_TYPES = ['feature', 'class', 'subclass', 'race', 'subrace', 'background', 'feat', 'item', 'magic-item'] as const satisfies readonly EntryType[];

// The entries whose resources, states or creature holders another entry's "<slug>#id" can name. Each held copy of an
// item keeps its own states, companions and uses, so an item's state or companion is never one, and only a resource it
// shares by key. A spell names its summons.
export function referenceHolderTypes(kind: NamedKind): readonly EntryType[] {
  const notItems = HOLDER_TYPES.filter((type) => !ITEM_TYPES.includes(type));
  switch (kind) {
    case 'resource':
      return HOLDER_TYPES;
    case 'state':
      return notItems;
    case 'creature':
    case 'companion':
      return [...notItems, 'spell'];
  }
}

// A spell's summons goes by the spell's name.
export function referableOf(entry: LibraryEntry, kind: NamedKind): Named[] {
  if (ITEM_TYPES.includes(entry.type)) {
    return kind === 'resource'
      ? entry.entry.effects.flatMap((effect) => (effect.kind === 'resource' && effect.sharedAs !== undefined ? [{ id: effect.id, name: effect.name }] : []))
      : [];
  }
  const summons = (kind === 'creature' || kind === 'companion') && entry.type === 'spell' && entry.entry.summons !== undefined ? [{ id: entry.entry.summons.id, name: entry.entry.name }] : [];
  return [...entry.entry.effects.flatMap((effect) => namedIn(effect, kind)), ...summons];
}

// "<slug>#id" of every companion, form and spell's summons of the library, which a creature rule may name.
export function creatureReferencesIn(entries: readonly LibraryEntry[]): string[] {
  return entries.flatMap((entry) =>
    referenceHolderTypes('creature').includes(entry.type) ? referableOf(entry, 'creature').map((named) => `${slugOf(entry)}#${named.id}`) : [],
  );
}

// "<slug>#id" of every form of the library, held where its states are.
export function formReferencesIn(entries: readonly LibraryEntry[]): string[] {
  return entries.flatMap((entry) =>
    referenceHolderTypes('state').includes(entry.type) ? formIdsOf(entry.entry.effects).map((id) => `${slugOf(entry)}#${id}`) : [],
  );
}

// The shared pools the library has, each with the names of the resources in it.
export function sharedPoolsOf(entries: readonly LibraryEntry[]): Map<string, string[]> {
  const pools = new Map<string, string[]>();
  for (const entry of entries) {
    for (const effect of entry.entry.effects) {
      if (effect.kind === 'resource' && effect.sharedAs !== undefined) {
        pools.set(effect.sharedAs, [...new Set([...(pools.get(effect.sharedAs) ?? []), effect.name])]);
      }
    }
  }
  return pools;
}

// The first entry by this slug that declares a resource or state another entry can name, as a "<slug>#id" reference
// finds it, and those it declares.
export function namedHolder(entries: readonly LibraryEntry[], slug: string, kind: NamedKind): { entry: LibraryEntry; named: Named[] } | null {
  for (const entry of entries) {
    const named = referableOf(entry, kind);
    if (named.length > 0 && slugOf(entry) === slug) {
      return { entry, named };
    }
  }
  return null;
}

// The name of what a reference names: "#id" one of `own`, "<slug>#id" one of the library's; null when none declares it.
export function referencedName(reference: string, kind: NamedKind, own: readonly Named[], entries: readonly LibraryEntry[]): string | null {
  const at = reference.indexOf('#');
  const owner = reference.slice(0, Math.max(at, 0));
  const id = reference.slice(at + 1);
  const named = owner === '' ? own : (namedHolder(entries, owner, kind)?.named ?? []);
  return named.find((candidate) => candidate.id === id)?.name ?? null;
}

const ID_BASE_LENGTH = 90;

// A resource's or state's id from its name, as the books make them (Luck points is luck-points), or `fallback` when the
// name has no letter or digit to make one from.
export function idFromName(name: string, fallback: string): string {
  const base = name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, ID_BASE_LENGTH)
    .replace(/^-+|-+$/g, '');
  return base === '' ? fallback : base;
}

export type ChooseEffect = Extract<Effect, { kind: 'choose' }>;

// The choices an entry makes, in every effect list it carries.
export function choicesOf(entry: { effects: readonly Effect[]; progression?: ClassProgression }): ChooseEffect[] {
  return effectListsOf(entry).flatMap((list) => list.filter((effect): effect is ChooseEffect => effect.kind === 'choose'));
}
