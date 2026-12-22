import type { TFunction } from 'i18next';
import type { Campaign } from '@/domain/campaign';
import type { CreatureData } from '@/domain/creature';
import { HOMEBREW_BOOK } from '@/domain/homebrewForm';
import type { ItemValue } from '@/domain/inventory';
import { entriesUnderRules, slugOf } from '@/domain/library';
import {
  entryIdPrefix,
  isCorePackId,
  isHomebrewPackId,
  packIdOf,
  type EntryType,
  type Fact,
  type LibraryEntry,
  type PackHeader,
  type SpellEntry,
} from '@/domain/pack';
import type { Recovery } from '@/domain/play';
import type { LoadProblem } from '@/hooks/useLoaded';
import type { Library } from '@/platform/storage/packs';
import { formatHundredths } from '@/rules/format';
import { sortPacks } from './packsView';

export const LIBRARY_FILTERS = [
  'all',
  'spell',
  'item',
  'magic-item',
  'tool',
  'class',
  'subclass',
  'race',
  'background',
  'feat',
  'feature',
  'language',
  'creature',
  'reference',
] as const;

export type LibraryFilter = (typeof LIBRARY_FILTERS)[number];

export const SPELL_TYPES: readonly EntryType[] = ['spell'];
export const GEAR_TYPES: readonly EntryType[] = ['item', 'magic-item', 'tool'];
export const GEAR_FILTERS: readonly LibraryFilter[] = ['all', 'item', 'magic-item', 'tool'];
export const TOOL_TYPES: readonly EntryType[] = ['tool'];
export const LANGUAGE_TYPES: readonly EntryType[] = ['language'];
export const WEAPON_TYPES: readonly EntryType[] = ['item'];

export function isWeaponEntry(entry: LibraryEntry): boolean {
  return entry.type === 'item' && entry.entry.weapon !== null;
}

export const RESULTS_STEP = 100;

export function filterTypes(filter: LibraryFilter, all: readonly EntryType[]): readonly EntryType[] {
  if (filter === 'all') {
    return all;
  }
  return filter === 'race' ? ['race', 'subrace'] : [filter];
}

export function sortedOfTypes(entries: readonly LibraryEntry[], types: readonly EntryType[]): LibraryEntry[] {
  return entries
    .filter((entry) => types.includes(entry.type))
    .sort((a, b) => a.entry.name.localeCompare(b.entry.name, 'en') || a.id.localeCompare(b.id, 'en'));
}

export function searchNeedle(query: string): string {
  return query.trim().toLocaleLowerCase('en');
}

export function containsSearch(text: string, needle: string): boolean {
  return text.toLocaleLowerCase('en').includes(needle);
}

export function matchingName(entries: readonly LibraryEntry[], query: string): readonly LibraryEntry[] {
  const needle = searchNeedle(query);
  const matches = (text: string) => containsSearch(text, needle);
  return needle === ''
    ? entries
    : entries.filter((entry) => matches(entry.entry.name) || (entry.type === 'subclass' && matches(entry.entry.title)));
}

function nameKey(name: string): string {
  return name.trim().toLocaleLowerCase('en');
}

export function withoutNames(entries: readonly LibraryEntry[], names: readonly string[]): readonly LibraryEntry[] {
  const taken = new Set(names.map(nameKey));
  return entries.filter((entry) => !taken.has(nameKey(entry.entry.name)));
}

// Entries pinned by slug go first under `title`, the rest under `restTitle` (recently used forms).
export interface PickerPins {
  slugs: readonly string[];
  title: string;
  restTitle: string;
}

// The pinned entries in the order of their slugs, and the others as they come.
export function pinnedFirst(entries: readonly LibraryEntry[], slugs: readonly string[]): { pinned: LibraryEntry[]; rest: LibraryEntry[] } {
  const rank = new Map(slugs.map((slug, index) => [slug, index]));
  const rankOf = (entry: LibraryEntry) => rank.get(slugOf(entry));
  return {
    pinned: entries.filter((entry) => rankOf(entry) !== undefined).sort((a, b) => (rankOf(a) ?? 0) - (rankOf(b) ?? 0)),
    rest: entries.filter((entry) => rankOf(entry) === undefined),
  };
}

// Shows only the entries it keeps until its switch is on (a class's spell list, with All spells).
export interface PickerNarrow {
  label: string;
  keep: (entry: LibraryEntry) => boolean;
}

export function pickerNarrows(narrow: PickerNarrow | readonly PickerNarrow[] | undefined): readonly PickerNarrow[] {
  if (narrow === undefined) {
    return [];
  }
  return 'keep' in narrow ? [narrow] : narrow;
}

export function narrowedEntries(
  entries: readonly LibraryEntry[],
  narrows: readonly PickerNarrow[],
  switchedOn: readonly boolean[],
): LibraryEntry[] {
  const keeps = narrows.filter((_, index) => switchedOn[index] !== true).map((narrow) => narrow.keep);
  return entries.filter((entry) => keeps.every((keep) => keep(entry)));
}

export function coreProblem({ coreFailure }: Pick<Library, 'coreFailure'>): LoadProblem | null {
  return coreFailure === null ? null : { error: coreFailure.error, messageKey: 'errors.coreNotLoaded' };
}

export function shownInCampaign(
  entries: readonly LibraryEntry[],
  campaign: Pick<Campaign, 'packIds' | 'optionalRules'>,
): LibraryEntry[] {
  return entriesUnderRules(entries, rulesOnIn(campaign));
}

// A pack's optional rule stays listed when the pack is switched off, but counts only while the pack is on.
export function rulesOnIn(campaign: Pick<Campaign, 'packIds' | 'optionalRules'>): string[] {
  return campaign.optionalRules.filter((rule) => {
    const packId = packIdOf(rule);
    return isCorePackId(packId) || campaign.packIds.includes(packId);
  });
}

export function upperFirst(text: string): string {
  return text.charAt(0).toLocaleUpperCase('en') + text.slice(1);
}

export function entryTitle(libraryEntry: LibraryEntry): string {
  return libraryEntry.type === 'subclass' ? libraryEntry.entry.title : libraryEntry.entry.name;
}

export function entryRuleName(
  libraryEntry: LibraryEntry,
  packs: readonly Pick<PackHeader, 'optionalRules'>[],
): string | null {
  const { rule } = libraryEntry.entry;
  if (rule === null) {
    return null;
  }
  const declared = packs.flatMap((pack) => pack.optionalRules).find((candidate) => candidate.id === rule);
  return declared?.name ?? upperFirst(rule.slice(rule.lastIndexOf(':') + 1).replaceAll('-', ' '));
}

export type NamedPack = Pick<PackHeader, 'id' | 'name'>;

export function namedPacks(library: Pick<Library, 'packs' | 'homebrewPacks'>): NamedPack[] {
  return [...library.packs, ...library.homebrewPacks];
}

export function packName(packId: string, packs: readonly NamedPack[], t: TFunction): string {
  const pack = packs.find((candidate) => candidate.id === packId);
  if (pack !== undefined) {
    return pack.name;
  }
  return isHomebrewPackId(packId) ? t('library.packs.homebrew') : packId;
}

// The core packs first, then imported packs and then homebrew packs, each in name order.
export function packChoices(library: Pick<Library, 'packs' | 'homebrewPacks'>, t: TFunction): NamedPack[] {
  return [
    ...sortPacks(library.packs).map(({ id, name }) => ({ id, name })),
    ...sortPacks(library.homebrewPacks).map(({ id, name }) => ({ id, name: t('library.homebrewPackChoice', { name }) })),
  ];
}

export function shownPack(packId: string | null, choices: readonly NamedPack[]): string | null {
  return choices.some((choice) => choice.id === packId) ? packId : null;
}

export function ofPack(entries: readonly LibraryEntry[], packId: string | null): readonly LibraryEntry[] {
  return packId === null ? entries : entries.filter((entry) => entry.packId === packId);
}

export interface NameLookup {
  (packId: string, type: EntryType, slug: string): string;
  found: (packId: string, type: EntryType, slug: string) => string | null;
}

// Slugs point at entries of the same edition in any pack; the entry's own pack wins.
export function nameLookup(entries: readonly LibraryEntry[]): NameLookup {
  const byId = new Map<string, string>();
  const bySlug = new Map<string, string>();
  for (const { id, packId, type, entry } of entries) {
    byId.set(id, entry.name);
    const slugKey = `${type}:${id.slice(entryIdPrefix(packId, type).length)}`;
    if (!bySlug.has(slugKey)) {
      bySlug.set(slugKey, entry.name);
    }
  }
  const found = (packId: string, type: EntryType, slug: string) =>
    byId.get(`${entryIdPrefix(packId, type)}${slug}`) ?? bySlug.get(`${type}:${slug}`) ?? null;
  return Object.assign(
    (packId: string, type: EntryType, slug: string) =>
      found(packId, type, slug) ?? upperFirst(slug.replaceAll('-', ' ')),
    { found },
  );
}

function valueText(value: ItemValue, t: TFunction): string {
  return t('library.value', { amount: value.amount, coin: t(`library.coins.${value.coin}`) });
}

function weightText(hundredths: number, t: TFunction): string {
  return t('gear.pounds', { weight: formatHundredths(hundredths) });
}

function joined(parts: readonly (string | null)[]): string {
  return upperFirst(parts.filter((part): part is string => part !== null).join(', '));
}

export function spellSummary({ level, school }: Pick<SpellEntry, 'level' | 'school'>, t: TFunction): string {
  const schoolName = t(`library.schools.${school}`);
  return upperFirst(
    level === 0 ? t('library.summary.cantrip', { school: schoolName }) : t('library.summary.spell', { level, school: schoolName }),
  );
}

export function entrySummary(libraryEntry: LibraryEntry, t: TFunction, nameOf: NameLookup): string {
  const { packId } = libraryEntry;
  switch (libraryEntry.type) {
    case 'spell':
      return spellSummary(libraryEntry.entry, t);
    case 'item': {
      const { category, bundle, value, weightHundredths } = libraryEntry.entry;
      return joined([
        t(`library.itemCategories.${category}`),
        bundle > 1 ? t('library.summary.bundle', { size: bundle }) : null,
        value === null ? null : valueText(value, t),
        weightHundredths === null ? null : weightText(weightHundredths, t),
      ]);
    }
    case 'magic-item': {
      const { rarity, kind } = libraryEntry.entry;
      const kindName = t(`library.magicItemKinds.${kind}`);
      return upperFirst(
        rarity === 'varies'
          ? t('library.summary.rarityVaries', { kind: kindName })
          : t('library.summary.magicItem', { rarity: t(`library.rarities.${rarity}`), kind: kindName }),
      );
    }
    case 'tool': {
      const { category, value, weightHundredths } = libraryEntry.entry;
      return joined([
        t(`library.toolCategories.${category}`),
        value === null ? null : valueText(value, t),
        weightHundredths === null ? null : weightText(weightHundredths, t),
      ]);
    }
    case 'class':
      return t('library.summary.class', { die: libraryEntry.entry.hitDie });
    case 'subclass':
      return t('library.summary.subclass', { name: nameOf(packId, 'class', libraryEntry.entry.class) });
    case 'race':
      return t('library.summary.race');
    case 'subrace': {
      const { parent } = libraryEntry.entry;
      return t('library.summary.subrace', { name: nameOf(packId, parent.type, parent.slug) });
    }
    case 'background':
      return t('library.summary.background');
    case 'feat':
      return t('library.summary.feat');
    case 'feature': {
      const { owner, level } = libraryEntry.entry;
      const name = nameOf(packId, owner.type, owner.slug);
      return level === null
        ? t('library.summary.feature', { name })
        : t('library.summary.featureLevel', { name, level });
    }
    case 'language':
      return t(`library.summary.languages.${libraryEntry.entry.kind}`);
    case 'reference': {
      const { about } = libraryEntry.entry;
      const name = about === null ? null : nameOf.found(packId, about.type, about.slug);
      return name === null ? t('library.summary.reference') : t('library.summary.about', { name });
    }
    case 'creature':
      return creatureSummary(libraryEntry.entry, t);
  }
}

// "Medium beast, challenge 1/4", "Medium swarm of tiny beasts, challenge 1/2".
export function creatureSummary(creature: CreatureData, t: TFunction): string {
  const size = t(`library.creatureSizes.${creature.size}`);
  const text = upperFirst(
    creature.swarm === null
      ? t('library.summary.creature', { size, type: t(`library.creatureTypes.${creature.creatureType}`) })
      : t('library.summary.swarm', {
          size,
          each: t(`library.creatureSizes.${creature.swarm}`),
          types: t(`library.creatureTypePlurals.${creature.creatureType}`),
        }),
  );
  return creature.challenge === null ? text : t('library.summary.challenge', { text, challenge: creature.challenge });
}

export type EntrySummary = (libraryEntry: LibraryEntry, t: TFunction, nameOf: NameLookup) => string;

export function proficiencySummary(libraryEntry: LibraryEntry, t: TFunction, nameOf: NameLookup): string {
  switch (libraryEntry.type) {
    case 'tool': {
      const { category, ability } = libraryEntry.entry;
      const categoryName = t(`library.toolCategories.${category}`);
      return ability === null
        ? categoryName
        : t('library.summary.toolAbility', { category: categoryName, ability: t(`abilities.${ability}`) });
    }
    case 'language':
      return t(`library.summary.languageKinds.${libraryEntry.entry.kind}`);
    case 'item': {
      const { weapon } = libraryEntry.entry;
      return weapon === null ? entrySummary(libraryEntry, t, nameOf) : t(`library.summary.weaponClasses.${weapon.class}`);
    }
    default:
      return entrySummary(libraryEntry, t, nameOf);
  }
}

function fact(label: string, value: string): Fact {
  return { label, value };
}

function chargesText(max: number, recovery: Recovery, t: TFunction): string {
  if (recovery.on === 'manual') {
    return t('library.charges.manual', { max });
  }
  const { amount } = recovery;
  const back =
    amount.kind === 'fixed'
      ? t(`library.charges.fixed.${recovery.on}`, { max, amount: amount.amount })
      : t(`library.charges.${amount.kind}.${recovery.on}`, { max });
  return recovery.on === 'longRest' && recovery.onShortRest !== null
    ? t('library.charges.alsoShortRest', { back, amount: recovery.onShortRest })
    : back;
}

export function componentNames({ verbal, somatic, material }: SpellEntry['components'], t: TFunction): string[] {
  return [
    ...(verbal ? [t('library.components.verbal')] : []),
    ...(somatic ? [t('library.components.somatic')] : []),
    ...(material === null ? [] : [t('library.components.material')]),
  ];
}

function typeFacts(libraryEntry: LibraryEntry, t: TFunction, nameOf: NameLookup): Fact[] {
  const { packId } = libraryEntry;
  switch (libraryEntry.type) {
    case 'spell': {
      const spell = libraryEntry.entry;
      const components = componentNames(spell.components, t);
      return [
        fact(t('library.facts.castingTime'), spell.castingTime),
        fact(t('library.facts.range'), spell.range),
        ...(components.length === 0 ? [] : [fact(t('library.facts.components'), components.join(', '))]),
        ...(spell.components.material === null ? [] : [fact(t('library.facts.material'), spell.components.material)]),
        fact(t('library.facts.duration'), spell.duration),
        ...(spell.concentration ? [fact(t('library.facts.concentration'), t('library.yes'))] : []),
        ...(spell.ritual ? [fact(t('library.facts.ritual'), t('library.yes'))] : []),
        ...(spell.classes.length === 0
          ? []
          : [fact(t('library.facts.classes'), spell.classes.map((slug) => nameOf(packId, 'class', slug)).join(', '))]),
      ];
    }
    case 'item': {
      const item = libraryEntry.entry;
      return [
        ...(item.value === null ? [] : [fact(t('library.facts.cost'), valueText(item.value, t))]),
        ...(item.weightHundredths === null ? [] : [fact(t('library.facts.weight'), weightText(item.weightHundredths, t))]),
        ...(item.bundle > 1 ? [fact(t('library.facts.bundle'), String(item.bundle))] : []),
      ];
    }
    case 'magic-item': {
      const item = libraryEntry.entry;
      const { attunement, charges } = item;
      return [
        ...(attunement.required
          ? [
              fact(
                t('library.facts.attunement'),
                attunement.by === null ? t('library.attunement') : t('library.attunementBy', { by: attunement.by }),
              ),
            ]
          : []),
        ...(charges === null ? [] : [fact(t('library.facts.charges'), chargesText(charges.max, charges.recovery, t))]),
        ...(item.weightHundredths === null ? [] : [fact(t('library.facts.weight'), weightText(item.weightHundredths, t))]),
      ];
    }
    case 'tool': {
      const tool = libraryEntry.entry;
      return [
        ...(tool.ability === null ? [] : [fact(t('library.facts.ability'), t(`abilities.${tool.ability}`))]),
        ...(tool.value === null ? [] : [fact(t('library.facts.cost'), valueText(tool.value, t))]),
        ...(tool.weightHundredths === null ? [] : [fact(t('library.facts.weight'), weightText(tool.weightHundredths, t))]),
      ];
    }
    case 'class':
      return [
        fact(t('library.facts.hitDie'), libraryEntry.entry.hitDie),
        fact(t('library.facts.subclassTitle'), libraryEntry.entry.subclassTitle),
      ];
    case 'background': {
      const { startingEquipment, startingCoins } = libraryEntry.entry;
      const coins = (['pp', 'gp', 'ep', 'sp', 'cp'] as const)
        .filter((coin) => startingCoins[coin] > 0)
        .map((coin) => valueText({ amount: startingCoins[coin], coin }, t));
      return [
        ...(startingEquipment.length === 0
          ? []
          : [
              fact(
                t('library.facts.equipment'),
                startingEquipment
                  .map(({ name, quantity }) => (quantity > 1 ? t('library.quantity', { name, quantity }) : name))
                  .join(', '),
              ),
            ]),
        ...(coins.length === 0 ? [] : [fact(t('library.facts.coins'), coins.join(', '))]),
      ];
    }
    case 'feat':
      return libraryEntry.entry.prerequisite === null
        ? []
        : [fact(t('library.facts.prerequisite'), libraryEntry.entry.prerequisite)];
    case 'language': {
      const { script, speakers } = libraryEntry.entry;
      return [
        ...(script === null ? [] : [fact(t('library.facts.script'), script)]),
        ...(speakers === '' ? [] : [fact(t('library.facts.speakers'), speakers)]),
      ];
    }
    case 'subclass':
    case 'race':
    case 'subrace':
    case 'feature':
    case 'reference':
    case 'creature':
      return [];
  }
}

export function entryFacts(libraryEntry: LibraryEntry, t: TFunction, nameOf: NameLookup): Fact[] {
  const printed = libraryEntry.entry.facts;
  const generated = typeFacts(libraryEntry, t, nameOf).filter(
    ({ label }) => !printed.some((own) => own.label === label),
  );
  return [...generated, ...printed];
}

export function sourceText(libraryEntry: LibraryEntry, packs: readonly NamedPack[], t: TFunction): string {
  const { packId, entry } = libraryEntry;
  const { page } = entry.source;
  const pack = packName(packId, packs, t);
  const book = isHomebrewPackId(packId) && entry.source.book === HOMEBREW_BOOK ? pack : entry.source.book;
  if (book === pack) {
    return page === null ? book : t('library.bookPage', { book, page });
  }
  return page === null
    ? t('library.source', { pack, book })
    : t('library.sourcePage', { pack, book, page });
}
