import { parseNameField, type FieldResult } from './characterInput';
import { SWAP_CANTRIPS, type Effect, type FeatureChoiceFrom, type Regain, type Requirement } from './effects';
import { plainLine } from './homebrewText';
import { slugOf, type FeatureOwner } from './library';
import type { Name } from './name';
import { FEATURE_OWNER_TYPES, homebrewEntryId, type EntryType, type HomebrewEntry, type LibraryEntry } from './pack';

const nameKey = (name: string) => name.trim().toLowerCase();

export function isPackNameTaken(name: string, otherNames: readonly string[]): boolean {
  const key = nameKey(name);
  return otherNames.some((other) => nameKey(other) === key);
}

// Where two entries of a type may not share a name: a feature's owner, level and parent feature, a subclass's class,
// a subrace's parent.
function nameScope(row: LibraryEntry): string {
  switch (row.type) {
    case 'feature':
      return `${row.entry.owner.type}:${row.entry.owner.slug}:${String(row.entry.level)}:${row.entry.parent ?? ''}`;
    case 'subclass':
      return row.entry.class;
    case 'subrace':
      return `${row.entry.parent.type}:${row.entry.parent.slug}`;
    default:
      return '';
  }
}

export function isEntryNameTaken(row: LibraryEntry, entries: readonly LibraryEntry[]): boolean {
  const key = nameKey(row.entry.name);
  const scope = nameScope(row);
  return entries.some(
    (other) =>
      other.id !== row.id &&
      other.packId === row.packId &&
      other.type === row.type &&
      nameScope(other) === scope &&
      nameKey(other.entry.name) === key,
  );
}

export function isCopyNameTaken(copies: readonly LibraryEntry[], entries: readonly LibraryEntry[]): boolean {
  return copies.some((copy) => isEntryNameTaken(copy, entries));
}

export function parseHomebrewPackName(text: string, otherNames: readonly string[]): FieldResult<Name> {
  const parsed = parseNameField(plainLine(text));
  return parsed.ok && isPackNameTaken(parsed.value, otherNames) ? { ok: false, issue: { kind: 'nameTaken' } } : parsed;
}

function copiedHomebrewEntry<R extends HomebrewEntry>(row: R, packId: string, slug: string, now: number): R {
  const id = homebrewEntryId(packId, row.type, slug);
  return { ...row, id, packId, entry: { ...row.entry, id }, createdAt: now, updatedAt: now };
}

// The new slugs of the copied owners and their features, by their old ones.
interface Relink {
  owner: (type: FeatureOwner['type'], slug: string) => string;
  feature: (slug: string) => string;
  // A "<slug>#<id>": an entry of the naming entry's own type first, then a feature, as the rules look one up.
  reference: (reference: string, from: EntryType) => string;
}

function relinkedFrom(from: FeatureChoiceFrom, relink: Relink): FeatureChoiceFrom {
  if (Array.isArray(from)) {
    return from.map(relink.feature);
  }
  return from === 'children' ? from : { childrenOf: relink.feature(from.childrenOf) };
}

function relinkedRegain(regain: Regain, link: (reference: string) => string): Regain {
  if (regain.kind !== 'slots') {
    return { ...regain, resource: link(regain.resource) };
  }
  return regain.price === undefined ? regain : { ...regain, price: { ...regain.price, resource: link(regain.price.resource) } };
}

function relinkedEffect(effect: Effect, from: EntryType, relink: Relink): Effect {
  const link = (reference: string) => relink.reference(reference, from);
  const bound = 'state' in effect ? { ...effect, state: link(effect.state) } : effect;
  switch (bound.kind) {
    case 'action':
      return {
        ...bound,
        ...(bound.uses === undefined ? {} : { uses: link(bound.uses) }),
        ...(bound.costs === undefined ? {} : { costs: bound.costs.map((cost) => ({ ...cost, resource: link(cost.resource) })) }),
        ...(bound.starts === undefined ? {} : { starts: link(bound.starts) }),
        ...(bound.unlessState === undefined ? {} : { unlessState: link(bound.unlessState) }),
        ...(bound.regain === undefined ? {} : { regain: relinkedRegain(bound.regain, link) }),
        ...(bound.bringsUp === undefined ? {} : { bringsUp: link(bound.bringsUp) }),
      };
    case 'state':
      return {
        ...bound,
        ...(bound.within === undefined ? {} : { within: link(bound.within) }),
        ...(bound.pick?.of.type === 'feature' ? { pick: { ...bound.pick, of: { type: 'feature', from: relinkedFrom(bound.pick.of.from, relink) } } } : {}),
      };
    case 'choose':
      return bound.of.type === 'feature' ? { ...bound, of: { type: 'feature', from: relinkedFrom(bound.of.from, relink) } } : bound;
    case 'feature':
      return { ...bound, feature: relink.feature(bound.feature) };
    case 'swap':
      return bound.of === SWAP_CANTRIPS ? bound : { ...bound, of: link(bound.of) };
    case 'stateChange':
      return { ...bound, of: link(bound.of) };
    case 'creatureRule':
      return { ...bound, on: link(bound.on) };
    default:
      return bound;
  }
}

function relinkedRequirement(requires: Requirement | null, relink: Relink): Requirement | null {
  return requires?.features === undefined ? requires : { ...requires, features: requires.features.map(relink.feature) };
}

function relinkedEffects(list: readonly Effect[], from: EntryType, relink: Relink): Effect[] {
  return list.map((effect) => relinkedEffect(effect, from, relink));
}

function withRelinkedEffects<R extends HomebrewEntry>(row: R, relink: Relink): R {
  return { ...row, entry: { ...row.entry, effects: relinkedEffects(row.entry.effects, row.type, relink) } };
}

function relinked(row: HomebrewEntry, owner: FeatureOwner, relink: Relink): HomebrewEntry {
  const linked = withRelinkedEffects(row, relink);
  switch (linked.type) {
    case 'feature': {
      const { entry } = linked;
      return {
        ...linked,
        entry: {
          ...entry,
          owner,
          parent: entry.parent === null ? null : relink.feature(entry.parent),
          requires: relinkedRequirement(entry.requires, relink),
          ...(entry.replaces === undefined ? {} : { replaces: entry.replaces.map(relink.feature) }),
        },
      };
    }
    case 'feat': {
      const { entry } = linked;
      return {
        ...linked,
        entry: {
          ...entry,
          requires: relinkedRequirement(entry.requires, relink),
          ...(entry.replaces === undefined ? {} : { replaces: entry.replaces.map(relink.feature) }),
        },
      };
    }
    case 'class': {
      const { progression } = linked.entry;
      const lists = (list: readonly Effect[]) => relinkedEffects(list, 'class', relink);
      return {
        ...linked,
        entry: {
          ...linked.entry,
          progression: {
            ...progression,
            proficiencies: lists(progression.proficiencies),
            multiclass: { ...progression.multiclass, proficiencies: lists(progression.multiclass.proficiencies) },
          },
        },
      };
    }
    case 'subclass':
      return { ...linked, entry: { ...linked.entry, class: relink.owner('class', linked.entry.class) } };
    default:
      return linked;
  }
}

function isFeatureOwnerType(type: EntryType): type is FeatureOwner['type'] {
  return FEATURE_OWNER_TYPES.some((ownerType) => ownerType === type);
}

interface CopiedOwner {
  row: HomebrewEntry;
  from: FeatureOwner;
  to: FeatureOwner;
  features: HomebrewEntry[];
}

// Copy to pack: the entry under a new slug in the target pack, made now. A race, subrace, background, feat, class or
// subclass takes along the features its own pack gives it, options and level features alike, each under a new slug,
// so they belong to the copy. A class also takes along its own pack's subclasses with their features, belonging to the
// copy. What they and the copies name of each other follows. The copy comes first.
export function copiedHomebrewEntries(
  row: HomebrewEntry,
  packRows: readonly HomebrewEntry[],
  packId: string,
  newSlug: () => string,
  now: number,
): [HomebrewEntry, ...HomebrewEntry[]] {
  if (!isFeatureOwnerType(row.type)) {
    return [copiedHomebrewEntry(row, packId, newSlug(), now)];
  }
  const featureSlugs = new Map<string, string>();
  const copiedOwner = (ownerRow: HomebrewEntry, type: FeatureOwner['type']): CopiedOwner => {
    const from: FeatureOwner = { type, slug: slugOf(ownerRow) };
    const to: FeatureOwner = { type, slug: newSlug() };
    const features = packRows.filter(
      (candidate) =>
        candidate.type === 'feature' &&
        candidate.packId === ownerRow.packId &&
        candidate.entry.owner.type === type &&
        candidate.entry.owner.slug === from.slug,
    );
    for (const feature of features) {
      featureSlugs.set(slugOf(feature), newSlug());
    }
    return { row: ownerRow, from, to, features };
  };
  const main = copiedOwner(row, row.type);
  const subclasses = (row.type === 'class' ? packRows : [])
    .filter((candidate) => candidate.type === 'subclass' && candidate.packId === row.packId && candidate.entry.class === main.from.slug)
    .map((subclass) => copiedOwner(subclass, 'subclass'));
  const owners = [main, ...subclasses];
  const ownerSlug = (type: EntryType, slug: string) => owners.find((owner) => owner.from.type === type && owner.from.slug === slug)?.to.slug;
  const feature = (slug: string) => featureSlugs.get(slug) ?? slug;
  const relink: Relink = {
    owner: (type, slug) => ownerSlug(type, slug) ?? slug,
    feature,
    reference: (reference, from) => {
      const at = reference.indexOf('#');
      if (at <= 0) {
        return reference;
      }
      const slug = reference.slice(0, at);
      const asOwner = ownerSlug(from, slug) ?? owners.find((owner) => owner.from.slug === slug)?.to.slug;
      const asFeature = featureSlugs.get(slug);
      const mapped = from === 'feature' ? (asFeature ?? asOwner) : (asOwner ?? asFeature);
      return mapped === undefined ? reference : `${mapped}${reference.slice(at)}`;
    },
  };
  const copies = (owner: CopiedOwner): [HomebrewEntry, ...HomebrewEntry[]] => [
    relinked(copiedHomebrewEntry(owner.row, packId, owner.to.slug, now), owner.to, relink),
    ...owner.features.map((featureRow) => relinked(copiedHomebrewEntry(featureRow, packId, feature(slugOf(featureRow)), now), owner.to, relink)),
  ];
  return [...copies(main), ...subclasses.flatMap(copies)];
}
