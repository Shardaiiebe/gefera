import { rulesOnIn, shownInCampaign } from '@/library/libraryView';
import { derive, type Sheet } from '@/rules/derive';
import { TOOL_PICK_PREFIX } from '@/rules/deriveProficiencies';
import type { Campaign } from './campaign';
import type { Character } from './character';
import type { CharacterFileData } from './characterFile';
import type { Companion } from './companion';
import { GEAR_TYPES, referencesOf, type EntryReference, type ReferenceKind } from './entryReferences';
import type { Item } from './inventory';
import { libraryOf, slugOf, subraceChain, type Library } from './library';
import type { Note } from './note';
import {
  ENTRY_TYPES,
  FEATURE_OWNER_TYPES,
  isEntryIdOf,
  isHomebrewPackId,
  packIdOf,
  type EntryType,
  type HomebrewEntry,
  type HomebrewPack,
  type LibraryEntry,
  type LibraryRef,
  type PackHeader,
} from './pack';

export interface UsedSource {
  character: Character;
  items: readonly Item[];
  companions: readonly Pick<Companion, 'libraryRef'>[];
  sheet: Sheet | null;
  library: Library | null;
}

const SLUG_CHOICES = ['feature', 'feat', 'spell', 'tool', 'language'] as const satisfies readonly EntryType[];

function isSlugChoice(type: string): type is (typeof SLUG_CHOICES)[number] {
  return SLUG_CHOICES.some((choice) => choice === type);
}

function entryRef(entryId: string): LibraryRef {
  return { packId: packIdOf(entryId), entryId };
}

function isLibraryEntryId(id: string): boolean {
  return ENTRY_TYPES.some((type) => isEntryIdOf(id, packIdOf(id), type));
}

function slugIds(library: Library | null, type: EntryType, slugs: readonly string[]): string[] {
  return library === null ? [] : slugs.flatMap((slug) => library.bySlug(type, slug)?.id ?? []);
}

const PROFICIENCY_KEYS = [
  ['tools', 'tool', TOOL_PICK_PREFIX],
  ['languages', 'language', 'language:'],
  ['weapons', 'item', 'weapon:'],
] as const;

function proficiencyIds(library: Library | null, { proficiencies }: Sheet): string[] {
  return PROFICIENCY_KEYS.flatMap(([list, type, prefix]) => {
    const held: readonly { key: string | null }[] = proficiencies[list];
    return slugIds(library, type, held.flatMap(({ key }) => (key?.startsWith(prefix) === true ? [key.slice(prefix.length)] : [])));
  });
}

function subraceIds(library: Library | null, ref: LibraryRef | null): string[] {
  if (library === null || ref === null) {
    return [];
  }
  const subrace = library.get(ref);
  return subrace?.type === 'subrace' ? subraceChain(subrace, (slug) => library.bySlug('subrace', slug)).map((each) => each.id) : [];
}

function entriesUsedBy({ character, items, companions, sheet, library }: UsedSource): Set<string> {
  const { build } = character;
  const refs: (LibraryRef | null)[] = [
    ...character.spells.map((spell) => spell.libraryRef),
    ...items.map((item) => item.libraryRef),
    ...companions.map((companion) => companion.libraryRef),
    ...(sheet?.spells.map((spell) => spell.libraryRef) ?? []),
  ];
  const forms = [...character.recentForms, ...(sheet?.states.flatMap((state) => state.form?.picked ?? []) ?? [])];
  const ids: string[] = slugIds(library, 'creature', forms);
  if (build !== null) {
    refs.push(build.race?.race ?? null, build.race?.subrace ?? null, build.background);
    ids.push(...subraceIds(library, build.race?.subrace ?? null));
    for (const buildClass of build.classes) {
      refs.push(buildClass.class, buildClass.subclass);
      refs.push(...buildClass.levels.map(({ improvement }) => (improvement?.kind === 'feat' ? improvement.feat : null)));
      ids.push(...slugIds(library, 'spell', buildClass.spellsKnown));
    }
  }
  for (const choice of sheet?.allChoices ?? []) {
    const { type } = choice.spec;
    if (isSlugChoice(type)) {
      ids.push(...slugIds(library, type, choice.picked));
    }
  }
  if (sheet !== null) {
    ids.push(...proficiencyIds(library, sheet));
  }
  return new Set(
    [...refs.flatMap((ref) => (ref === null ? [] : [ref.entryId])), ...(sheet?.features.map((feature) => feature.id) ?? []), ...ids].filter(
      isLibraryEntryId,
    ),
  );
}

function packsOf(used: ReadonlySet<string>): Set<string> {
  return new Set([...used].map(packIdOf));
}

function rulesOf(used: ReadonlySet<string>, library: Library): Set<string> {
  return new Set([...used].flatMap((id) => library.get(entryRef(id))?.entry.rule ?? []));
}

export function packsUsedBy(source: UsedSource): Set<string> {
  return packsOf(entriesUsedBy(source));
}

export function rulesUsedBy(source: UsedSource & { library: Library }): Set<string> {
  return rulesOf(entriesUsedBy(source), source.library);
}

const NAMED: readonly ReferenceKind[] = ['list', 'bonus', 'requirement'];
const NOT_IN_PACKS: readonly ReferenceKind[] = ['gear', 'requirement'];

function lookUp(library: Library, types: readonly EntryType[], slug: string): LibraryEntry | undefined {
  return types.reduce<LibraryEntry | undefined>((found, type) => found ?? library.bySlug(type, slug), undefined);
}

// A pack item comes with its contents, as creation copies it; a piece inside it doesn't bring its own.
function gearEntries(library: Library, slug: string): LibraryEntry[] {
  const found = lookUp(library, GEAR_TYPES, slug);
  if (found === undefined) {
    return [];
  }
  const contents = found.type === 'item' ? found.entry.contents.flatMap(({ item }) => lookUp(library, GEAR_TYPES, item) ?? []) : [];
  return [found, ...contents];
}

const spellListsIn = (entry: LibraryEntry) => entry.entry.effects.flatMap((effect) => (effect.kind === 'spellList' ? [effect] : []));

// As listAdditions widens a list: by the spell lists of its class and of that class's top-level features.
function listEntries(library: Library, slug: string, found: LibraryEntry | undefined): LibraryEntry[] {
  const own = found === undefined ? [] : [found];
  const features = library.featuresOf({ type: 'class', slug }).filter((feature) => feature.entry.parent === null && spellListsIn(feature).length > 0);
  const lists = [...own, ...features].flatMap(spellListsIn);
  const classes = new Set([slug, ...lists.flatMap((list) => list.lists ?? [])]);
  return [
    ...own,
    ...features,
    ...library.entries.filter((entry) => entry.type === 'spell' && isHomebrew(entry) && entry.entry.classes.some((name) => classes.has(name))),
    ...lists.flatMap((list) => list.spells ?? []).flatMap((spell) => library.bySlug('spell', spell) ?? []),
  ];
}

function targetsOf(library: Library, { types, slug, kind }: EntryReference): LibraryEntry[] {
  if (kind === 'gear') {
    return gearEntries(library, slug);
  }
  const found = lookUp(library, types, slug);
  if (kind === 'options') {
    return found?.type === 'feature' ? library.childrenOf(found) : [];
  }
  if (kind === 'list') {
    return listEntries(library, slug, found);
  }
  return found === undefined ? [] : [found];
}

function dataEntries(entry: LibraryEntry, library: Library): LibraryEntry[] {
  switch (entry.type) {
    case 'subrace': {
      const parent = library.bySlug(entry.entry.parent.type, entry.entry.parent.slug);
      return parent === undefined ? [] : [parent];
    }
    case 'background':
      return entry.entry.startingEquipment.flatMap(({ item }) => (item === null ? [] : gearEntries(library, item)));
    default:
      return [];
  }
}

function isFeatureOwner(entry: LibraryEntry): entry is Extract<LibraryEntry, { type: (typeof FEATURE_OWNER_TYPES)[number] }> {
  return FEATURE_OWNER_TYPES.some((type) => type === entry.type);
}

function isHomebrew(entry: LibraryEntry): boolean {
  return isHomebrewPackId(entry.packId);
}

function classEntries(entry: LibraryEntry, library: Library): LibraryEntry[] {
  if (entry.type !== 'class' || !isHomebrew(entry)) {
    return [];
  }
  const slug = slugOf(entry);
  return library.entries.filter(
    (linked) => (linked.type === 'subclass' && linked.entry.class === slug) || (linked.type === 'spell' && linked.entry.classes.includes(slug)),
  );
}

interface Links {
  follow: LibraryEntry[];
  named: LibraryEntry[];
  book: LibraryEntry[];
}

// What derive only checks or matches by slug is named, without its own links.
function linksOf(entry: LibraryEntry, library: Library): Links {
  const follow = [
    ...(isFeatureOwner(entry) ? library.featuresOf({ type: entry.type, slug: slugOf(entry) }) : []),
    ...(entry.type === 'feature' ? library.childrenOf(entry) : []),
    ...classEntries(entry, library),
  ];
  const named: LibraryEntry[] = [];
  const book: LibraryEntry[] = [];
  if (isHomebrew(entry)) {
    follow.push(...dataEntries(entry, library));
    for (const reference of referencesOf(entry)) {
      const targets = targetsOf(library, reference);
      (NAMED.includes(reference.kind) ? named : follow).push(...targets);
      if (!NOT_IN_PACKS.includes(reference.kind)) {
        book.push(...targets.filter((target) => !isHomebrew(target)));
      }
    }
  }
  return { follow: follow.filter(isHomebrew), named: named.filter(isHomebrew), book };
}

// An entry of a homebrew pack the campaign has off comes along only when the character names it by id; only its own
// links are looked up with the off packs in the library.
function homebrewUsedBy(
  used: ReadonlySet<string>,
  libraries: { campaign: Library; all: Library },
  isOff: (packId: string) => boolean,
): { ids: Set<string>; book: LibraryEntry[] } {
  const queue = [...used].flatMap((id) => libraries.all.get(entryRef(id)) ?? []);
  const followed = new Set(queue.map((entry) => entry.id));
  const named = new Set<string>();
  const book: LibraryEntry[] = [];
  for (let index = 0; index < queue.length; index += 1) {
    const entry = queue[index];
    const links = entry === undefined ? { follow: [], named: [], book: [] } : linksOf(entry, isOff(entry.packId) ? libraries.all : libraries.campaign);
    for (const linked of links.follow) {
      if (!followed.has(linked.id)) {
        followed.add(linked.id);
        queue.push(linked);
      }
    }
    for (const linked of links.named) {
      named.add(linked.id);
    }
    book.push(...links.book);
  }
  return { ids: new Set([...followed, ...named].filter((id) => isHomebrewPackId(packIdOf(id)))), book };
}

export interface ShareSource {
  character: Character;
  items: readonly Item[];
  notes: readonly Note[];
  companions: readonly Companion[];
  campaign: Pick<Campaign, 'packIds' | 'optionalRules'>;
  // `entries` are the book entries of the core rules and the campaign's packs; `homebrew` the rows of the campaign's
  // homebrew packs and of the off ones the character names entries of.
  entries: readonly LibraryEntry[];
  homebrew: readonly HomebrewEntry[];
  packs: readonly PackHeader[];
  homebrewPacks: readonly HomebrewPack[];
}

export function characterShareData(source: ShareSource, includeNotes: boolean): CharacterFileData {
  const { character, items, companions, campaign } = source;
  const isOff = (packId: string) => isHomebrewPackId(packId) && !campaign.packIds.includes(packId);
  const onHomebrew = source.homebrew.filter((entry) => !isOff(entry.packId));
  const offHomebrew = source.homebrew.filter((entry) => isOff(entry.packId));
  const library = libraryOf(shownInCampaign([...source.entries, ...onHomebrew], campaign), rulesOnIn(campaign));
  const all = libraryOf(shownInCampaign([...source.entries, ...onHomebrew, ...offHomebrew], campaign), rulesOnIn(campaign));
  const sheet = character.build === null ? null : derive({ ...character, build: character.build }, library, items);
  const used = entriesUsedBy({ character, items, companions, sheet, library });
  const { ids: homebrewIds, book } = homebrewUsedBy(used, { campaign: library, all }, isOff);
  const usedPacks = new Set([...packsOf(used), ...book.map((entry) => entry.packId)]);
  const usedRules = new Set([...rulesOf(used, library), ...book.flatMap((entry) => entry.entry.rule ?? [])]);
  const homebrew = source.homebrew.filter((entry) => homebrewIds.has(entry.id));
  const homebrewPackIds = new Set(homebrew.map((entry) => entry.packId));
  const packs = source.packs.filter((pack) => usedPacks.has(pack.id));
  return {
    character: { ...character, lastLevelUp: null },
    items: [...items],
    notes: includeNotes ? [...source.notes] : [],
    companions: [...companions],
    homebrewPacks: source.homebrewPacks.filter((pack) => homebrewPackIds.has(pack.id)),
    homebrew,
    packs: packs.map(({ id, name, version }) => ({ id, name, version })),
    rules: packs.flatMap((pack) => pack.optionalRules.flatMap(({ id, name }) => (usedRules.has(id) ? [{ id, name }] : []))),
  };
}
