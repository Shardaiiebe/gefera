import type { Build, BuildClass } from '@/domain/character';
import type { Effect, EffectKind, FeatureChoiceFrom, Spellcasting } from '@/domain/effects';
import { isMagicItem, type Item } from '@/domain/inventory';
import { slugOf, slugOfId, subraceChain, type FeatureOwner, type Library } from '@/domain/library';
import type { EntryType, LibraryEntry, LibraryEntryOf, LibraryRef } from '@/domain/pack';
import type { AcWarning } from './armorClass';

type OwnerEntry = LibraryEntryOf<FeatureOwner['type']>;

// What the sheet names as the origin of a value: an owner entry and, for class features, the class level.
export interface SheetSource {
  id: string;
  name: string;
  level: number | null;
}

// One list of effects in play. Keys use the carrying entry's id; `level` is the class level for class and subclass
// owners and the character level otherwise (design 1.4).
export interface EffectSource {
  entry: LibraryEntry;
  effects: readonly Effect[];
  source: SheetSource;
  level: number;
  classId: string | null;
  item: Item | null;
  // Kinds of the entry's own effects that don't apply: the race's ability bonuses a subrace below it replaces.
  replacedKinds: readonly EffectKind[];
  // A feature an optional rule adds to its owner, which the player can strike.
  strikable: boolean;
  // Which take of a repeatable feat this is, from 1; 1 for every other source.
  take: number;
}

// A held feature the player struck through `build.removed`.
export interface StruckFeature {
  entry: LibraryEntryOf<'feature'>;
  source: SheetSource;
}

export interface ResolvedClass {
  build: BuildClass;
  entry: LibraryEntryOf<'class'>;
  subclass: LibraryEntryOf<'subclass'> | null;
  level: number;
  spellcasting: Spellcasting | null;
}

export type Warning =
  | { kind: 'missingEntry'; ref: LibraryRef }
  | { kind: 'missingSlug'; type: EntryType; slug: string; source: SheetSource }
  // A held state change whose state no entry declares, or that drops a line its entry doesn't show, or a note going with
  // a line its entry doesn't show. Nothing stored
  // hangs on them, so they don't count as missing content. `owner` is the entry the reference's slug names, if any.
  | { kind: 'missingState'; reference: string; owner: string | null; source: SheetSource }
  | { kind: 'missingLine'; name: string; source: SheetSource }
  | { kind: 'multiclassPrerequisite'; className: string }
  | { kind: 'armor'; warning: AcWarning };

export interface Resolved {
  classes: ResolvedClass[];
  race: LibraryEntryOf<'race'> | null;
  // From the one under the race down to the stored subrace.
  subraces: LibraryEntryOf<'subrace'>[];
  background: LibraryEntryOf<'background'> | null;
  sources: EffectSource[];
  // Held picks whose requirement fails, and what they grant: listed, but none of their effects apply.
  lapsed: EffectSource[];
  struck: StruckFeature[];
  // The held entries that replace a feature, by the replaced feature's id.
  replacedBy: ReadonlyMap<string, readonly EffectSource[]>;
  warnings: Warning[];
}

export function hasMissingContent(warnings: readonly Warning[]): boolean {
  return warnings.some((warning) => warning.kind === 'missingEntry' || warning.kind === 'missingSlug');
}

// A repeatable feat's later takes number their choices, so each take keeps its own picks.
export function choiceKey(entryId: string, chooseId: string, take = 1): string {
  return take === 1 ? `${entryId}#${chooseId}` : `${entryId}#${chooseId}#${String(take)}`;
}

// The entry and choose ids of a choice key, without a take's number. Neither id holds a `#`.
export function choiceKeyParts(key: string): { entryId: string; chooseId: string } {
  const [entryId = '', chooseId = ''] = key.split('#');
  return { entryId, chooseId };
}

const FEATURE_KEY_PREFIX = 'feature:';

// The `build.removed` key that strikes a held feature.
export function featureKey(entryId: string): string {
  return `${FEATURE_KEY_PREFIX}${entryId}`;
}

export function activeEffects(source: EffectSource): { effect: Effect; index: number }[] {
  return source.effects.flatMap((effect, index) =>
    (effect.from ?? 1) <= source.level && !source.replacedKinds.includes(effect.kind) ? [{ effect, index }] : [],
  );
}

// Each copy of a magic item has its own uses and states.
export function resourceOwner(source: EffectSource): string {
  return source.item === null ? source.entry.id : `item:${source.item.id}`;
}

export function listedFeatures(source: EffectSource, from: FeatureChoiceFrom, library: Library): LibraryEntryOf<'feature'>[] {
  if (from === 'children') {
    return source.entry.type === 'feature' ? library.childrenOf(source.entry) : [];
  }
  if (Array.isArray(from)) {
    return from.flatMap((slug) => library.bySlug('feature', slug) ?? []);
  }
  const parent = library.bySlug('feature', from.childrenOf);
  return parent === undefined ? [] : library.childrenOf(parent);
}

function sameOwner(a: { type: string; slug: string }, b: { type: string; slug: string }): boolean {
  return a.type === b.type && a.slug === b.slug;
}

function listedOptions(lists: readonly (readonly Effect[])[]): Set<string> {
  return new Set(
    lists.flat().flatMap((effect) => (effect.kind === 'choose' && effect.of.type === 'feature' && Array.isArray(effect.of.from) ? effect.of.from : [])),
  );
}

// Picks that stopped working: per choice key the picked slugs, and the ids of feats taken at an improvement level.
export interface LapsedPicks {
  picks: ReadonlyMap<string, { has: (slug: string) => boolean }>;
  feats: { has: (id: string) => boolean };
}

const NO_LAPSED_PICKS: LapsedPicks = { picks: new Map(), feats: new Set() };

// Feature ids left out of the build: struck by the player, or replaced by a held entry; and the lapsed picks.
interface Skipped {
  struck: ReadonlySet<string>;
  replaced: ReadonlySet<string>;
  lapsed: LapsedPicks;
}

class Collector {
  readonly sources: EffectSource[] = [];
  readonly lapsed: EffectSource[] = [];
  readonly struck: StruckFeature[] = [];
  readonly warnings: Warning[] = [];
  private readonly seen = new Set<string>();
  private readonly collecting = new Set<string>();
  private readonly takes = new Map<string, number>();
  // Lapsed picks are collected last, so an entry a working source also grants is held as working.
  private readonly deferred: (() => void)[] = [];
  private lapsing = false;

  constructor(
    private readonly library: Library,
    private readonly build: Build,
    private readonly skipped: Skipped,
    private readonly level: number,
    // Per active state key, the option picked when it started.
    private readonly statePicks: ReadonlyMap<string, string>,
  ) {}

  private add(source: EffectSource): void {
    (this.lapsing ? this.lapsed : this.sources).push(source);
    for (const { effect } of activeEffects(source)) {
      if (effect.kind === 'feature') {
        this.grant(effect.feature, source);
      } else if (effect.kind === 'choose' && (effect.of.type === 'feature' || effect.of.type === 'feat')) {
        const key = choiceKey(source.entry.id, effect.id, source.take);
        const lapsed = this.skipped.lapsed.picks.get(key);
        const feats = effect.of.type === 'feat';
        for (const slug of this.build.picks[key] ?? []) {
          const take = () => {
            if (feats) {
              this.pickFeat(slug, source);
            } else {
              this.grant(slug, source);
            }
          };
          if (lapsed?.has(slug) === true) {
            this.defer(take);
          } else {
            take();
          }
        }
      } else if (effect.kind === 'state' && effect.pick?.of.type === 'feature') {
        const picked = this.statePicks.get(`${resourceOwner(source)}#${effect.id}`);
        if (picked !== undefined && listedFeatures(source, effect.pick.of.from, this.library).some((option) => slugOf(option) === picked)) {
          this.grant(picked, source);
        }
      }
    }
  }

  defer(take: () => void): void {
    if (this.lapsing) {
      take();
    } else {
      this.deferred.push(take);
    }
  }

  // The lapsed picks, and everything they grant, as lapsed sources.
  collectLapsed(): void {
    this.lapsing = true;
    for (const take of this.deferred) {
      take();
    }
  }

  private pickFeat(slug: string, from: EffectSource): void {
    const feat = this.library.bySlug('feat', slug);
    if (feat === undefined) {
      this.warnings.push({ kind: 'missingSlug', type: 'feat', slug, source: from.source });
      return;
    }
    this.feat(feat);
  }

  // A feat is held once, however many picks and improvements name it, unless it is repeatable. A feat whose picks lead
  // back to a feat being collected stops there.
  feat(feat: LibraryEntryOf<'feat'>): void {
    if (this.collecting.has(feat.id) || (this.seen.has(feat.id) && feat.entry.repeatable !== true)) {
      return;
    }
    this.seen.add(feat.id);
    this.collecting.add(feat.id);
    const take = (this.takes.get(feat.id) ?? 0) + 1;
    this.takes.set(feat.id, take);
    this.owner(feat, feat.entry.effects, { id: feat.id, name: feat.entry.name, level: null }, this.level, null, { take });
    this.collecting.delete(feat.id);
  }

  private grant(slug: string, from: EffectSource): void {
    const feature = this.library.bySlug('feature', slug);
    if (feature === undefined) {
      this.warnings.push({ kind: 'missingSlug', type: 'feature', slug, source: from.source });
      return;
    }
    this.addFeature(feature, from.source, from.level, from.classId, false);
  }

  private addFeature(feature: LibraryEntryOf<'feature'>, source: SheetSource, level: number, classId: string | null, strikable: boolean): void {
    if (this.seen.has(feature.id)) {
      return;
    }
    this.seen.add(feature.id);
    if (this.skipped.replaced.has(feature.id)) {
      return;
    }
    if (strikable && this.skipped.struck.has(feature.id)) {
      this.struck.push({ entry: feature, source });
      return;
    }
    this.add({ entry: feature, effects: feature.entry.effects, source, level, classId, item: null, replacedKinds: [], strikable, take: 1 });
  }

  // The owner's own effects, then its features in level order with what they grant. A feature with a parent, or one
  // a feature choice of this owner lists (a feat or background variant), is an option and is held only when picked
  // or granted. Tasha's Cauldron p. 30: each optional feature is the player's to take or leave, so a feature held by
  // level that an optional rule adds to an owner outside that rule can be struck.
  owner(
    entry: OwnerEntry,
    effects: readonly Effect[],
    source: SheetSource,
    level: number,
    classId: string | null,
    { replacedKinds = [], take = 1 }: { replacedKinds?: readonly EffectKind[]; take?: number } = {},
  ): void {
    this.add({ entry, effects, source, level, classId, item: null, replacedKinds, strikable: false, take });
    const owner = { type: entry.type, slug: slugOf(entry) };
    const features = this.library.featuresOf(owner);
    const options = listedOptions([effects, ...features.map((feature) => feature.entry.effects)]);
    for (const feature of features) {
      const gainedAt = feature.entry.level;
      const isOption = feature.entry.parent !== null || options.has(slugOf(feature));
      if (!sameOwner(feature.entry.owner, owner) || isOption || (gainedAt !== null && gainedAt > level)) {
        continue;
      }
      const { rule } = feature.entry;
      this.addFeature(feature, { ...source, level: gainedAt }, level, classId, rule !== null && rule !== entry.entry.rule);
    }
  }

  equipped(item: Item, level: number): void {
    if (!item.equipped || (item.needsAttunement && !item.attuned) || item.libraryRef === null) {
      return;
    }
    const entry = this.library.get(item.libraryRef);
    const magic = isMagicItem(item);
    if (entry === undefined) {
      if (magic) {
        this.warnings.push({ kind: 'missingEntry', ref: item.libraryRef });
      }
      return;
    }
    // A plain item counts only for the effects it carries, so plain weapons and armour stay off the feature list.
    if (!magic && entry.entry.effects.length === 0) {
      return;
    }
    this.add({
      entry,
      effects: entry.entry.effects,
      source: { id: item.id, name: item.name, level: null },
      level,
      classId: null,
      item,
      replacedKinds: [],
      strikable: false,
      take: 1,
    });
  }
}

function resolveClass(
  library: Library,
  buildClass: BuildClass,
  warnings: Warning[],
): ResolvedClass | null {
  const entry = library.get(buildClass.class);
  if (entry?.type !== 'class') {
    warnings.push({ kind: 'missingEntry', ref: buildClass.class });
    return null;
  }
  let subclass: LibraryEntryOf<'subclass'> | null = null;
  if (buildClass.subclass !== null) {
    const found = library.get(buildClass.subclass);
    if (found?.type === 'subclass') {
      subclass = found;
    } else {
      warnings.push({ kind: 'missingEntry', ref: buildClass.subclass });
    }
  }
  return {
    build: buildClass,
    entry,
    subclass,
    level: buildClass.levels.length,
    spellcasting: entry.entry.progression.spellcasting ?? subclass?.entry.spellcasting ?? null,
  };
}

function resolveOne<T extends EntryType>(
  library: Library,
  ref: LibraryRef | null,
  type: T,
  warnings: Warning[],
): LibraryEntryOf<T> | null {
  if (ref === null) {
    return null;
  }
  const entry = library.get(ref);
  if (entry?.type !== type) {
    warnings.push({ kind: 'missingEntry', ref });
    return null;
  }
  return entry as LibraryEntryOf<T>;
}

// A feat taken at an Ability Score Improvement needs its optional rule on, though the library holds it either way.
function improvementFeat(library: Library, ref: LibraryRef, warnings: Warning[]): LibraryEntryOf<'feat'> | null {
  const feat = resolveOne(library, ref, 'feat', warnings);
  if (feat === null || library.ruleOn(feat.entry.rule)) {
    return feat;
  }
  warnings.push({ kind: 'missingEntry', ref });
  return null;
}

export const matchKey = (text: string) => text.trim().toLocaleLowerCase('en');

function replacesOf(entry: LibraryEntry): readonly string[] {
  switch (entry.type) {
    case 'feature':
    case 'feat':
      return entry.entry.replaces ?? [];
    case 'subrace':
      return entry.entry.replaces?.features ?? [];
    default:
      return [];
  }
}

// Tasha's Cauldron p. 30, Optional Class Features: a replaced feature stops working. Names match within one class's
// features (or, without a class, the race's, background's and feats'; a subrace's only those of the race and subraces
// above it), since a replaced feature's slug differs per subclass and pack. A replaced feature replaces nothing
// itself; replacers that replace each other in a loop are all kept. Keyed by the replaced feature's id, with the kept
// entries that replace it.
function replacedFeatures(sources: readonly EffectSource[], subraces: readonly LibraryEntryOf<'subrace'>[]): Map<string, EffectSource[]> {
  const above = (subrace: LibraryEntry) => subraces.slice(0, subraces.findIndex((each) => each.id === subrace.id) + 1).map((each) => each.entry.parent);
  const replacers = (source: EffectSource) => {
    const { entry } = source;
    if (entry.type !== 'feature') {
      return [];
    }
    return sources.filter(
      (by) =>
        by.entry.id !== entry.id &&
        by.classId === source.classId &&
        (by.entry.type !== 'subrace' || above(by.entry).some((owner) => sameOwner(entry.entry.owner, owner))) &&
        replacesOf(by.entry).some((replaced) => matchKey(replaced) === slugOf(entry) || matchKey(replaced) === matchKey(entry.entry.name)),
    );
  };
  const pending = new Map(sources.map((source) => [source.entry.id, replacers(source)]));
  const kept = new Set<string>();
  const replaced = new Map<string, EffectSource[]>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const [id, by] of pending) {
      if (by.some((source) => kept.has(source.entry.id))) {
        replaced.set(id, by);
      } else if (by.every((source) => replaced.has(source.entry.id))) {
        kept.add(id);
      } else {
        continue;
      }
      pending.delete(id);
      changed = true;
    }
  }
  return new Map([...replaced].map(([id, by]) => [id, by.filter((source) => kept.has(source.entry.id))]));
}

interface Owners {
  classes: readonly ResolvedClass[];
  race: LibraryEntryOf<'race'> | null;
  subraces: readonly LibraryEntryOf<'subrace'>[];
  background: LibraryEntryOf<'background'> | null;
  feats: readonly LibraryEntryOf<'feat'>[];
}

interface Held {
  items: readonly Item[];
  statePicks: ReadonlyMap<string, string>;
}

function collect(library: Library, build: Build, owners: Owners, { items, statePicks }: Held, level: number, skipped: Skipped): Collector {
  const { classes, race, subraces, background, feats } = owners;
  const collector = new Collector(library, build, skipped, level, statePicks);
  classes.forEach((resolved, index) => {
    const { entry, subclass } = resolved;
    const { progression } = entry.entry;
    const granted = index === 0 ? progression.proficiencies : progression.multiclass.proficiencies;
    const source = { id: entry.id, name: entry.entry.name, level: null };
    collector.owner(entry, [...entry.entry.effects, ...granted], source, resolved.level, entry.id);
    if (subclass !== null) {
      const subclassSource = { id: subclass.id, name: subclass.entry.name, level: null };
      collector.owner(subclass, subclass.entry.effects, subclassSource, resolved.level, entry.id);
    }
  });
  [race, ...subraces].forEach((owner, index) => {
    if (owner !== null) {
      const source = { id: owner.id, name: owner.entry.name, level: null };
      const replacedKinds = subraces.slice(index).flatMap((below) => below.entry.replaces?.effects ?? []);
      collector.owner(owner, owner.entry.effects, source, level, null, { replacedKinds });
    }
  });
  if (background !== null) {
    collector.owner(background, background.entry.effects, { id: background.id, name: background.entry.name, level: null }, level, null);
  }
  for (const feat of feats) {
    if (skipped.lapsed.feats.has(feat.id)) {
      collector.defer(() => {
        collector.feat(feat);
      });
    } else {
      collector.feat(feat);
    }
  }
  for (const item of items) {
    collector.equipped(item, level);
  }
  collector.collectLapsed();
  return collector;
}

// `statePicks`: the options picked for the states the character is in, keyed by state, held as a picked option is.
export function resolveBuild(
  build: Build,
  library: Library,
  items: readonly Item[],
  statePicks: ReadonlyMap<string, string> = new Map(),
  lapsed: LapsedPicks = NO_LAPSED_PICKS,
): Resolved {
  const warnings: Warning[] = [];
  const level = Math.max(1, build.classes.reduce((sum, buildClass) => sum + buildClass.levels.length, 0));
  const classes = build.classes.flatMap((buildClass) => resolveClass(library, buildClass, warnings) ?? []);
  const race = resolveOne(library, build.race?.race ?? null, 'race', warnings);
  const subrace = resolveOne(library, build.race?.subrace ?? null, 'subrace', warnings);
  const subraces = subrace === null ? [] : subraceChain(subrace, (slug) => library.bySlug('subrace', slug));
  const top = subraces[0];
  const raceSlug = build.race === null ? null : slugOfId(build.race.race.entryId);
  // A parent the library lacks, a loop, or a race other than the stored one.
  if (top !== undefined && (top.entry.parent.type !== 'race' || top.entry.parent.slug !== raceSlug)) {
    const { type, slug } = top.entry.parent;
    warnings.push({ kind: 'missingSlug', type, slug, source: { id: top.id, name: top.entry.name, level: null } });
  }
  const background = resolveOne(library, build.background, 'background', warnings);
  // In the order they were taken, so a repeatable feat's takes keep their numbers whichever class gains a level.
  const feats = classes
    .flatMap((resolved) =>
      resolved.build.levels.flatMap((buildLevel) => {
        const feat = buildLevel.improvement?.kind === 'feat' ? improvementFeat(library, buildLevel.improvement.feat, warnings) : null;
        return feat === null ? [] : [{ feat, at: buildLevel.characterLevel }];
      }),
    )
    .sort((a, b) => a.at - b.at)
    .map(({ feat }) => feat);
  const owners = { classes, race, subraces, background, feats };
  const struck = new Set(
    build.removed.flatMap((key) => (key.startsWith(FEATURE_KEY_PREFIX) ? [key.slice(FEATURE_KEY_PREFIX.length)] : [])),
  );
  const held = collect(library, build, owners, { items, statePicks }, level, { struck, replaced: new Set(), lapsed });
  const replacedBy = replacedFeatures(held.sources, subraces);
  const replaced = new Set(replacedBy.keys());
  const collector = replaced.size === 0 ? held : collect(library, build, owners, { items, statePicks }, level, { struck, replaced, lapsed });
  return {
    classes,
    race,
    subraces,
    background,
    sources: collector.sources,
    lapsed: collector.lapsed,
    struck: collector.struck,
    replacedBy,
    warnings: [...warnings, ...collector.warnings],
  };
}
