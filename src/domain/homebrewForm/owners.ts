import { MAX_LEVEL } from '@/rules/level';
import { EFFECT_KINDS, type EffectKind } from '../effects';
import { slugOf, type FeatureOwner } from '../library';
import type { EntryType, LibraryEntry, LibraryEntryOf, SubraceEntry } from '../pack';

export interface OwnerOption {
  slug: string;
  name: string;
  packId: string;
}

const byName = (a: LibraryEntry, b: LibraryEntry) => a.entry.name.localeCompare(b.entry.name, 'en') || a.id.localeCompare(b.id, 'en');

// One option per slug, because the stored reference is the slug; the first entry in name order names it.
export function ownerOptions(entries: readonly LibraryEntry[], type: EntryType): OwnerOption[] {
  const sorted = entries.filter((entry) => entry.type === type).sort(byName);
  const options: OwnerOption[] = [];
  for (const entry of sorted) {
    const slug = slugOf(entry);
    if (!options.some((option) => option.slug === slug)) {
      options.push({ slug, name: entry.entry.name, packId: entry.packId });
    }
  }
  return options;
}

// The entry a slug points at from an entry of `packId`: the one in that pack, else the first in the library.
function entryAt<T extends EntryType>(
  entries: readonly LibraryEntry[],
  packId: string,
  type: T,
  slug: string,
): LibraryEntryOf<T> | undefined {
  const matching = entries.filter((entry): entry is LibraryEntryOf<T> => entry.type === type && slugOf(entry) === slug);
  return matching.find((entry) => entry.packId === packId) ?? matching[0];
}

function isFeatureOf(entry: LibraryEntry, owner: FeatureOwner): entry is LibraryEntryOf<'feature'> {
  return entry.type === 'feature' && entry.entry.owner.type === owner.type && entry.entry.owner.slug === owner.slug;
}

// The names of the features an owner has, one per name, in name order.
function featureNamesOf(entries: readonly LibraryEntry[], owner: FeatureOwner): string[] {
  const names = entries
    .filter((entry) => isFeatureOf(entry, owner))
    .sort(byName)
    .map((entry) => entry.entry.name);
  return [...new Set(names)];
}

// The effect kinds an entry carries itself, in the vocabulary's order.
function effectKindsOf(entry: LibraryEntry | undefined): EffectKind[] {
  const held = new Set(entry?.entry.effects.map((effect) => effect.kind) ?? []);
  return EFFECT_KINDS.filter((kind) => held.has(kind));
}

// A subclass belongs to a class by slug, so the picker offers each slug once: the entry ownerOptions names it by.
export function subclassClassOffers(entries: readonly LibraryEntry[]): (entry: LibraryEntry) => boolean {
  const offered = new Set(
    ownerOptions(entries, 'class').map((option) => entries.find((entry) => entry.type === 'class' && entry.packId === option.packId && slugOf(entry) === option.slug)?.id),
  );
  return (entry) => entry.type === 'class' && offered.has(entry.id);
}

export type LevelMilestone = { kind: 'subclass'; title: string } | { kind: 'improvement' } | { kind: 'spellcasting' };

export interface LevelRow {
  level: number;
  features: LibraryEntryOf<'feature'>[];
  milestones: LevelMilestone[];
}

// A class's or subclass's levels 1 to 20: the features each one brings, of every pack, in name order, and what the
// class gains there besides (its subclass, an Ability Score Improvement, spellcasting).
export function levelRows(owner: LibraryEntryOf<'class'> | LibraryEntryOf<'subclass'>, entries: readonly LibraryEntry[]): LevelRow[] {
  const features = entries
    .filter((entry): entry is LibraryEntryOf<'feature'> => isFeatureOf(entry, { type: owner.type, slug: slugOf(owner) }))
    .sort(byName);
  const casting = owner.type === 'class' ? owner.entry.progression.spellcasting : owner.entry.spellcasting;
  return Array.from({ length: MAX_LEVEL }, (_, index) => {
    const level = index + 1;
    const milestones: LevelMilestone[] = [];
    if (owner.type === 'class' && owner.entry.progression.subclassLevel === level) {
      milestones.push({ kind: 'subclass', title: owner.entry.subclassTitle });
    }
    if (owner.type === 'class' && owner.entry.progression.asiLevels.includes(level)) {
      milestones.push({ kind: 'improvement' });
    }
    if (casting !== null && casting.startsAt === level) {
      milestones.push({ kind: 'spellcasting' });
    }
    return { level, features: features.filter((feature) => feature.entry.level === level), milestones };
  });
}

type Nested = 'subrace' | 'feature';

function parentSlugOf(entry: LibraryEntry, type: Nested): string | null {
  if (type === 'subrace') {
    return entry.type === 'subrace' && entry.entry.parent.type === 'subrace' ? entry.entry.parent.slug : null;
  }
  return entry.type === 'feature' ? entry.entry.parent : null;
}

// The slugs of every subrace under a subrace, or every option under a feature, however deep.
export function descendantsOf(entries: readonly LibraryEntry[], type: Nested, slug: string): Set<string> {
  const found = new Set<string>();
  const queue = [slug];
  let next = queue.shift();
  while (next !== undefined) {
    for (const entry of entries) {
      const child = slugOf(entry);
      if (parentSlugOf(entry, type) === next && child !== slug && !found.has(child)) {
        found.add(child);
        queue.push(child);
      }
    }
    next = queue.shift();
  }
  return found;
}

// A subrace goes under a race, or under a subrace that is neither itself nor one below it.
export function parentOffer(entries: readonly LibraryEntry[], slug: string): (entry: LibraryEntry) => boolean {
  const below = descendantsOf(entries, 'subrace', slug);
  return (entry) => entry.type === 'race' || (entry.type === 'subrace' && slugOf(entry) !== slug && !below.has(slugOf(entry)));
}

// An option belongs to the same owner, and is neither the feature itself nor one of its options, however deep.
export function optionOfOffer(entries: readonly LibraryEntry[], owner: FeatureOwner, slug: string): (entry: LibraryEntry) => boolean {
  const below = descendantsOf(entries, 'feature', slug);
  return (entry) => isFeatureOf(entry, owner) && slugOf(entry) !== slug && !below.has(slugOf(entry));
}

// A background is granted its own features already, so its feature pick is another background's.
export function isOtherBackgroundFeature(entry: LibraryEntry, slug: string): boolean {
  return entry.type === 'feature' && entry.entry.owner.type === 'background' && entry.entry.owner.slug !== slug;
}

type SubraceParent = SubraceEntry['parent'];

interface Level {
  owner: SubraceParent;
  entry: LibraryEntry | undefined;
}

// The parent and every level above it up to the race, nearest first; a loop or a missing entry ends the walk.
function levelsAbove(entries: readonly LibraryEntry[], packId: string, parent: SubraceParent): Level[] {
  const levels: Level[] = [];
  let at: SubraceParent | null = parent;
  let from = packId;
  while (at !== null) {
    const { type, slug }: SubraceParent = at;
    if (levels.some(({ owner }) => owner.type === type && owner.slug === slug)) {
      break;
    }
    const entry: LibraryEntry | undefined = entryAt(entries, from, type, slug);
    levels.push({ owner: { type, slug }, entry });
    at = entry?.type === 'subrace' ? entry.entry.parent : null;
    from = entry?.packId ?? from;
  }
  return levels;
}

interface Replaceable {
  kinds: EffectKind[];
  traits: string[];
}

// What a subrace can replace: the effect kinds and trait names of every level above it up to the race, and what it
// replaces already, so those stay ticked.
export function replaceableAbove(
  entries: readonly LibraryEntry[],
  packId: string,
  parent: SubraceParent,
  held: { effects: readonly EffectKind[]; features: readonly string[] },
): Replaceable {
  const levels = levelsAbove(entries, packId, parent);
  const carried = new Set(levels.flatMap(({ entry }) => effectKindsOf(entry)));
  const names = [...new Set([...levels].reverse().flatMap(({ owner }) => featureNamesOf(entries, owner)))];
  return {
    kinds: EFFECT_KINDS.filter((kind) => carried.has(kind) || held.effects.includes(kind)),
    traits: [...held.features.filter((name) => !names.includes(name)), ...names],
  };
}
