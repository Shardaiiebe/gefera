import {
  CORE_RULE_IDS,
  entryIdPrefix,
  isCorePackId,
  PHB_PACK_ID,
  type EntryType,
  type FEATURE_OWNER_TYPES,
  type LibraryEntry,
  type LibraryEntryOf,
  type LibraryRef,
} from './pack';

export interface FeatureOwner {
  type: (typeof FEATURE_OWNER_TYPES)[number];
  slug: string;
}

// Lookups over the core rules and a campaign's packs; a slug resolves in the core rules first, then the Player's
// Handbook, then in pack order.
export interface Library {
  entries: readonly LibraryEntry[];
  get(ref: LibraryRef): LibraryEntry | undefined;
  bySlug<T extends EntryType>(type: T, slug: string): LibraryEntryOf<T> | undefined;
  featuresOf(owner: FeatureOwner): LibraryEntryOf<'feature'>[];
  childrenOf(parent: LibraryEntryOf<'feature'>): LibraryEntryOf<'feature'>[];
  ruleOn(rule: string | null): boolean;
}

export function slugOf(entry: Pick<LibraryEntry, 'id' | 'packId' | 'type'>): string {
  return entry.id.slice(entryIdPrefix(entry.packId, entry.type).length);
}

export function slugOfId(entryId: string): string {
  return entryId.slice(entryId.lastIndexOf(':') + 1);
}

function ownerKey({ type, slug }: FeatureOwner): string {
  return `${type}:${slug}`;
}

function byLevel(a: LibraryEntryOf<'feature'>, b: LibraryEntryOf<'feature'>): number {
  return (a.entry.level ?? 0) - (b.entry.level ?? 0);
}

// Entries tied to an optional rule count only while it is on, except a feat and its features under the feat's core rule:
// that rule gates taking the feat at an Ability Score Improvement (SRD 5.1 Feats), not a feat another entry grants.
export function entriesUnderRules(entries: readonly LibraryEntry[], optionalRules: readonly string[]): LibraryEntry[] {
  const featRules = new Set(entries.flatMap((entry) => (entry.type === 'feat' ? [`${slugOf(entry)}#${entry.entry.rule ?? ''}`] : [])));
  return entries.filter((libraryEntry) => {
    const { rule } = libraryEntry.entry;
    if (rule === null || optionalRules.includes(rule)) {
      return true;
    }
    return (
      CORE_RULE_IDS.includes(rule) &&
      (libraryEntry.type === 'feat' ||
        (libraryEntry.type === 'feature' && libraryEntry.entry.owner.type === 'feat' && featRules.has(`${libraryEntry.entry.owner.slug}#${rule}`)))
    );
  });
}

function lookupRank(packId: string): number {
  if (isCorePackId(packId)) {
    return 0;
  }
  return packId === PHB_PACK_ID ? 1 : 2;
}

// The core rules, then the Player's Handbook, which other books' slugs build on, then the other packs in their order.
export function inLookupOrder(entries: readonly LibraryEntry[]): LibraryEntry[] {
  return [...entries].sort((a, b) => lookupRank(a.packId) - lookupRank(b.packId));
}

export function libraryOf(entries: readonly LibraryEntry[], optionalRules: readonly string[]): Library {
  const ordered = inLookupOrder(entriesUnderRules(entries, optionalRules));
  const byId = new Map(ordered.map((entry) => [entry.id, entry]));
  const bySlug = new Map<string, LibraryEntry>();
  const features = new Map<string, LibraryEntryOf<'feature'>[]>();
  const children = new Map<string, LibraryEntryOf<'feature'>[]>();
  for (const entry of ordered) {
    const key = `${entry.type}:${slugOf(entry)}`;
    if (!bySlug.has(key)) {
      bySlug.set(key, entry);
    }
    if (entry.type === 'feature') {
      const owner = ownerKey(entry.entry.owner);
      features.set(owner, [...(features.get(owner) ?? []), entry]);
      if (entry.entry.parent !== null) {
        const parent = `${owner}#${entry.entry.parent}`;
        children.set(parent, [...(children.get(parent) ?? []), entry]);
      }
    }
  }
  return {
    entries: ordered,
    get: (ref) => byId.get(ref.entryId),
    bySlug: <T extends EntryType>(type: T, slug: string) => bySlug.get(`${type}:${slug}`) as LibraryEntryOf<T> | undefined,
    featuresOf: (owner) => [...(features.get(ownerKey(owner)) ?? [])].sort(byLevel),
    childrenOf: (parent) =>
      [...(children.get(`${ownerKey(parent.entry.owner)}#${slugOf(parent)}`) ?? [])].sort(byLevel),
    ruleOn: (rule) => rule === null || optionalRules.includes(rule),
  };
}

// The subraces from the one under the race down to `subrace`, following each parent that is a subrace. Stops at a
// parent `bySlug` lacks or one already in the chain.
export function subraceChain(
  subrace: LibraryEntryOf<'subrace'>,
  bySlug: (slug: string) => LibraryEntryOf<'subrace'> | undefined,
): LibraryEntryOf<'subrace'>[] {
  const chain = [subrace];
  let { parent } = subrace.entry;
  while (parent.type === 'subrace') {
    const found = bySlug(parent.slug);
    if (found === undefined || chain.includes(found)) {
      break;
    }
    chain.unshift(found);
    parent = found.entry.parent;
  }
  return chain;
}

export function subracesUnder(entries: readonly LibraryEntry[], parent: LibraryEntryOf<'race' | 'subrace'>): LibraryEntryOf<'subrace'>[] {
  const slug = slugOf(parent);
  return entries.filter(
    (entry): entry is LibraryEntryOf<'subrace'> => entry.type === 'subrace' && entry.entry.parent.type === parent.type && entry.entry.parent.slug === slug,
  );
}

export interface SubraceLevel {
  parent: LibraryEntryOf<'race' | 'subrace'>;
  options: LibraryEntryOf<'subrace'>[];
  // Null for none, `notFound` when a subrace is stored but this level leads to none of it.
  picked: LibraryEntryOf<'subrace'> | null | 'notFound';
  // What picking none stores: nothing under the race, the parent under a subrace.
  none: LibraryEntryOf<'subrace'> | null;
}

// The subrace levels from the race down, each picking the subrace of `chain` (null when no subrace is stored) whose
// parent is the level's parent, ending at a level without options or without a pick.
export function subraceLevels(
  race: LibraryEntryOf<'race'>,
  chain: readonly LibraryEntryOf<'subrace'>[] | null,
  optionsUnder: (parent: LibraryEntryOf<'race' | 'subrace'>) => LibraryEntryOf<'subrace'>[],
): SubraceLevel[] {
  const levels: SubraceLevel[] = [];
  let parent: LibraryEntryOf<'race' | 'subrace'> = race;
  for (;;) {
    const options = optionsUnder(parent);
    if (options.length === 0) {
      return levels;
    }
    const type: 'race' | 'subrace' = parent.type;
    const slug = slugOf(parent);
    const picked: LibraryEntryOf<'subrace'> | undefined = chain?.find(
      (each) => each.entry.parent.type === type && each.entry.parent.slug === slug && levels.every((level) => level.picked !== each),
    );
    const none = parent.type === 'subrace' ? parent : null;
    if (picked === undefined) {
      const stored = chain === null ? null : (chain.at(-1) ?? 'notFound');
      levels.push({ parent, options, picked: stored === none ? null : 'notFound', none });
      return levels;
    }
    levels.push({ parent, options, picked, none });
    parent = picked;
  }
}
