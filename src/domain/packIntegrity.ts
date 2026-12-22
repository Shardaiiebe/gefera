import { actionCosts, effectListsOf, lineNames, stateOf, SWAP_CANTRIPS, type Effect, type EffectKind, type FeatureChoiceFrom } from './effects';
import { referableOf, referenceHolderTypes } from './choiceIds';
import { dataReferences, effectReferences, type DataReference, type EntryReference } from './entryReferences';
import {
  entryIdPrefix,
  libraryEntriesOf,
  packIdOf,
  type EntryType,
  type FeatureEntry,
  type LibraryEntry,
  type PackFile,
} from './pack';
import { FEATURE_LEVEL } from './packSchema';

type Has = (type: EntryType, slug: string) => boolean;
type FeatureOf = (packId: string, slug: string) => FeatureEntry | undefined;
type OwnKinds = (type: EntryType, slug: string) => ReadonlySet<EffectKind> | undefined;

interface Lookup {
  has: Has;
  featureOf: FeatureOf;
  rules: ReadonlySet<string>;
  // "<slug>#<id>" of every resource effect, the identity an action's uses names.
  resources: ReadonlySet<string>;
  // "<slug>#<id>" of every state effect, the identity an action's starts and an effect's state name. Not an item's: its
  // state is keyed by the item the character holds, so only the item itself names it ("#id").
  states: ReadonlySet<string>;
  // The names of the action lines of the entries declaring each of `states`, which a state change may drop.
  stateLines: ReadonlyMap<string, ReadonlySet<string>>;
  parents: ReadonlySet<string>;
  // "<slug>#<id>" of every choose effect, the identity a swap effect names.
  choices: ReadonlySet<string>;
  // "<slug>#<id>" of every companion, every spell's summons and every state with a creature pick (a form), which a
  // creature rule names. Not an item's, as with states.
  creatureHolders: ReadonlySet<string>;
  // "<slug>#<id>" of every form, which an action line with its own creatures starts.
  forms: ReadonlySet<string>;
  // "<slug>#<id>" of every companion without a state and every spell's summons, which an action line brings up.
  broughtUp: ReadonlySet<string>;
  // The kinds of an entry's own effects, without its features'.
  ownKinds: OwnKinds;
  // A spell's level by slug, from the first pack that has it.
  spellLevels: ReadonlyMap<string, number>;
}

interface Owner {
  id: string;
  slug: string;
  type: EntryType;
}

// Whether "#id" names one of the entry's own ids, or "<slug>#id" one any pack has.
function resolves(reference: string, own: ReadonlySet<string>, all: ReadonlySet<string>): boolean {
  const [owner = '', id = ''] = reference.split('#');
  return owner === '' ? own.has(id) : all.has(reference);
}

function childrenParent(from: FeatureChoiceFrom, slug: string): string | null {
  if (Array.isArray(from)) {
    return null;
  }
  return from === 'children' ? slug : from.childrenOf;
}

// The features a choice or a state's pick offers.
function offeredFeatures(effect: Effect): FeatureChoiceFrom | null {
  if (effect.kind === 'choose') {
    return effect.of.type === 'feature' ? effect.of.from : null;
  }
  return effect.kind === 'state' && effect.pick?.of.type === 'feature' ? effect.pick.of.from : null;
}

function isForm(effect: Effect): effect is Extract<Effect, { kind: 'state' }> {
  return effect.kind === 'state' && effect.pick?.of.type === 'creature';
}

function holdsCreatures(effect: Effect): effect is Extract<Effect, { kind: 'companion' | 'state' }> {
  return effect.kind === 'companion' || isForm(effect);
}

// A companion bound to a state comes and goes with it, so no line brings it up.
function isStandingCompanion(effect: Effect): effect is Extract<Effect, { kind: 'companion' }> {
  return effect.kind === 'companion' && effect.state === undefined;
}

// Casts at a fixed level below the spell's own, which no slot could cast. A choice from a list is held to its highest
// level.
function castLevelProblems(effect: Effect, spellLevels: ReadonlyMap<string, number>): string[] {
  const below = (castLevel: number | undefined, level: number | undefined) => castLevel !== undefined && level !== undefined && castLevel < level;
  if (effect.kind === 'spells') {
    return effect.spells.flatMap(({ spell, freeCasts, castLevel = freeCasts?.castLevel }) =>
      below(castLevel, spellLevels.get(spell)) ? [`casts "${spell}" at level ${String(castLevel)}, below its own`] : [],
    );
  }
  if (effect.kind !== 'choose' || effect.of.type !== 'spell') {
    return [];
  }
  const { from, freeCasts } = effect.of;
  if (!Array.isArray(from)) {
    return below(freeCasts?.castLevel, from.maxLevel)
      ? [`casts spells up to level ${String(from.maxLevel)} at level ${String(freeCasts?.castLevel)}`]
      : [];
  }
  return from
    .filter((spell) => below(freeCasts?.castLevel, spellLevels.get(spell)))
    .map((spell) => `casts "${spell}" at level ${String(freeCasts?.castLevel)}, below its own`);
}

function effectProblems(owner: Owner, effects: readonly Effect[], field: string, lookup: Lookup): string[] {
  const { id, slug, type } = owner;
  const problems: string[] = [];
  const ownIds = (kind: 'resource' | 'state') => new Set(effects.flatMap((effect) => (effect.kind === kind ? [effect.id] : [])));
  const ownResources = ownIds('resource');
  const ownStates = ownIds('state');
  const ownHolders = new Set(effects.flatMap((effect) => (holdsCreatures(effect) ? [effect.id] : [])));
  const ownForms = new Set(effects.flatMap((effect) => (isForm(effect) ? [effect.id] : [])));
  const ownBroughtUp = new Set(effects.flatMap((effect) => (isStandingCompanion(effect) ? [effect.id] : [])));
  for (const effect of effects) {
    // Listed spells are soft references, which missingListedSpells reports.
    for (const reference of effectReferences(effect).filter(({ kind }) => kind !== 'listed')) {
      problems.push(...referenceProblems(id, field, reference, lookup.has));
    }
    for (const { resource: uses } of effect.kind === 'action' ? actionCosts(effect) : []) {
      if (!resolves(uses, ownResources, lookup.resources)) {
        problems.push(`${id}: ${field} uses "${uses}", which is no resource.`);
      }
    }
    const regain = effect.kind === 'action' ? effect.regain : undefined;
    if (regain !== undefined && regain.kind !== 'slots' && !resolves(regain.resource, ownResources, lookup.resources)) {
      problems.push(`${id}: ${field} regains "${regain.resource}", which is no resource.`);
    }
    if (regain?.kind === 'slots' && regain.price !== undefined && !resolves(regain.price.resource, ownResources, lookup.resources)) {
      problems.push(`${id}: ${field} pays "${regain.price.resource}", which is no resource.`);
    }
    if (effect.kind === 'action' && effect.starts !== undefined && !resolves(effect.starts, ownStates, lookup.states)) {
      problems.push(`${id}: ${field} starts "${effect.starts}", which is no state.`);
    } else if (effect.kind === 'action' && effect.creatures !== undefined && !resolves(effect.starts ?? '', ownForms, lookup.forms)) {
      problems.push(`${id}: ${field} starts "${effect.starts ?? ''}" with creatures of its own, which is no form.`);
    }
    if (effect.kind === 'action' && effect.bringsUp !== undefined && !resolves(effect.bringsUp, ownBroughtUp, lookup.broughtUp)) {
      problems.push(`${id}: ${field} brings up "${effect.bringsUp}", which is no companion without a state or spell summons.`);
    }
    const state = stateOf(effect);
    if (state !== undefined && !resolves(state, ownStates, lookup.states)) {
      problems.push(`${id}: ${field} holds in "${state}", which is no state.`);
    }
    if (effect.kind === 'action' && effect.unlessState !== undefined && !resolves(effect.unlessState, ownStates, lookup.states)) {
      problems.push(`${id}: ${field} is off in "${effect.unlessState}", which is no state.`);
    }
    if (effect.kind === 'stateChange') {
      problems.push(...stateChangeProblems(effect, lookup).map((problem) => `${id}: ${field} ${problem}.`));
    }
    if (effect.kind === 'state' && effect.within !== undefined && !resolves(effect.within, ownStates, lookup.states)) {
      problems.push(`${id}: ${field} has a state within "${effect.within}", which is no state.`);
    }
    const offered = offeredFeatures(effect);
    const parent = offered === null ? null : childrenParent(offered, slug);
    if (parent !== null && !lookup.parents.has(parent)) {
      problems.push(`${id}: ${field} offers the children of "${parent}", which has none.`);
    }
    if (effect.kind === 'creatureRule' && !resolves(effect.on, ownHolders, lookup.creatureHolders)) {
      problems.push(`${id}: ${field} changes the creature of "${effect.on}", which is no companion or form.`);
    }
    if (effect.kind === 'swap' && effect.of !== SWAP_CANTRIPS && !lookup.choices.has(effect.of)) {
      problems.push(`${id}: ${field} swaps "${effect.of}", which is no choice.`);
    }
    problems.push(...castLevelProblems(effect, lookup.spellLevels).map((problem) => `${id}: ${field} ${problem}.`));
    if (effect.kind === 'bonus' && effect.weapon === 'thisItem' && type !== 'item' && type !== 'magic-item') {
      problems.push(`${id}: ${field} has a bonus for "thisItem" on a ${type}, which is no item.`);
    }
  }
  const groups = effects.flatMap((effect) => (effect.kind === 'swap' && effect.group !== undefined ? [effect.group] : []));
  for (const group of new Set(groups)) {
    if (groups.filter((each) => each === group).length < 2) {
      problems.push(`${id}: ${field} has one swap in group "${group}", which needs two or more.`);
    }
  }
  return problems;
}

function stateChangeProblems({ of, drops = [] }: Extract<Effect, { kind: 'stateChange' }>, lookup: Lookup): string[] {
  const lines = lookup.stateLines.get(of);
  if (lines === undefined) {
    return [`changes "${of}", which is no state`];
  }
  return drops.filter((drop) => !lines.has(drop)).map((drop) => `drops "${drop}", which no line of the entry with "${of}" shows`);
}

function referenceProblems(id: string, field: string, { types, slug }: EntryReference, has: Has): string[] {
  return types.some((type) => has(type, slug)) ? [] : [missing(id, field, types[0], slug)];
}

const DATA_FIELDS = { list: 'spellcasting', gear: 'progression', requirement: 'requires', creature: 'summons' } as const satisfies Record<DataReference['kind'], string>;

function rulesDataProblems(libraryEntry: LibraryEntry, lookup: Lookup): string[] {
  const { id, packId, type } = libraryEntry;
  const slug = id.slice(entryIdPrefix(packId, type).length);
  const listProblems = (effects: readonly Effect[], field: string) =>
    effectProblems({ id, slug, type }, effects, field, lookup);
  const problems = listProblems(libraryEntry.entry.effects, 'effects');
  const lines = lineNames(libraryEntry.entry);
  for (const effect of libraryEntry.entry.effects) {
    if (effect.kind === 'note' && effect.line !== undefined && !lines.includes(effect.line)) {
      problems.push(`${id}: effects has a note going with "${effect.line}", which no line of the entry shows.`);
    }
  }
  if (libraryEntry.type === 'class') {
    const { progression } = libraryEntry.entry;
    problems.push(...listProblems(progression.proficiencies, 'progression'));
    problems.push(...listProblems(progression.multiclass.proficiencies, 'progression'));
  }
  for (const reference of dataReferences(libraryEntry)) {
    problems.push(...referenceProblems(id, DATA_FIELDS[reference.kind], reference, lookup.has));
  }
  return problems;
}

function typedSlug(type: EntryType, slug: string): string {
  return `${type}:${slug}`;
}

function nameKey(libraryEntry: LibraryEntry): string {
  const scope = libraryEntry.type === 'subclass' ? `${libraryEntry.entry.class}:` : '';
  return `${libraryEntry.type}:${scope}${libraryEntry.entry.name.trim().toLocaleLowerCase('en')}`;
}

function missing(id: string, field: string, type: EntryType, slug: string): string {
  return `${id}: ${field} points at ${type} "${slug}", which no pack has.`;
}

function featureProblems(id: string, packId: string, feature: FeatureEntry, has: Has, featureOf: FeatureOf): string[] {
  const { owner, level, parent } = feature;
  const problems: string[] = [];
  if (!has(owner.type, owner.slug)) {
    problems.push(missing(id, 'owner', owner.type, owner.slug));
  }
  const levelled = owner.type === 'class' || owner.type === 'subclass';
  if (levelled && (level === null || level < FEATURE_LEVEL.min || level > FEATURE_LEVEL.max)) {
    problems.push(`${id}: a ${owner.type} feature needs a level from 1 to 20, not ${String(level)}.`);
  }
  if (!levelled && level !== null) {
    problems.push(`${id}: a ${owner.type} feature has no level, not ${String(level)}.`);
  }
  if (parent !== null) {
    const found = featureOf(packId, parent);
    if (found === undefined) {
      problems.push(missing(id, 'parent', 'feature', parent));
    } else if (found.owner.type !== owner.type || found.owner.slug !== owner.slug) {
      problems.push(`${id}: its parent "${parent}" belongs to ${found.owner.type} "${found.owner.slug}".`);
    }
  }
  return problems;
}

function replacesItself(libraryEntry: LibraryEntry, slug: string): string[] {
  if (libraryEntry.type !== 'feature' && libraryEntry.type !== 'feat') {
    return [];
  }
  const own = [slug, libraryEntry.entry.name.trim().toLocaleLowerCase('en')];
  return (libraryEntry.entry.replaces ?? [])
    .filter((replaced) => own.includes(replaced.trim().toLocaleLowerCase('en')))
    .map((replaced) => `${libraryEntry.id}: replaces "${replaced}", which is itself.`);
}

// Derive drops the replaced kinds from the race's own effects, so the race has to carry them.
function replacedKindsProblems(id: string, parent: { type: string; slug: string }, kinds: readonly EffectKind[], ownKinds: OwnKinds): string[] {
  const held = parent.type === 'race' ? ownKinds('race', parent.slug) : undefined;
  if (held === undefined) {
    return [];
  }
  return kinds
    .filter((kind) => !held.has(kind))
    .map((kind) => `${id}: replaces the ${kind} effects of race "${parent.slug}", which has none.`);
}

function entryProblems(libraryEntry: LibraryEntry, lookup: Lookup): string[] {
  const { id, packId, type } = libraryEntry;
  const { has, featureOf, rules } = lookup;
  const problems: string[] = [];
  const { rule } = libraryEntry.entry;
  if (rule !== null && !rules.has(rule)) {
    problems.push(`${id}: rule "${rule}" is not declared by a core pack.`);
  }
  switch (libraryEntry.type) {
    case 'subclass':
      if (!has('class', libraryEntry.entry.class)) {
        problems.push(missing(id, 'class', 'class', libraryEntry.entry.class));
      }
      break;
    case 'subrace': {
      const { parent } = libraryEntry.entry;
      if (!has(parent.type, parent.slug)) {
        problems.push(missing(id, 'parent', parent.type, parent.slug));
      }
      problems.push(...replacedKindsProblems(id, parent, libraryEntry.entry.replaces?.effects ?? [], lookup.ownKinds));
      break;
    }
    case 'feature':
      problems.push(...featureProblems(id, packId, libraryEntry.entry, has, featureOf));
      break;
    case 'spell':
      for (const slug of libraryEntry.entry.classes.filter((candidate) => !has('class', candidate))) {
        problems.push(missing(id, 'classes', 'class', slug));
      }
      break;
    case 'background':
      for (const { item } of libraryEntry.entry.startingEquipment) {
        if (item !== null && !has('item', item)) {
          problems.push(missing(id, 'startingEquipment', 'item', item));
        }
      }
      break;
    case 'reference': {
      const { about } = libraryEntry.entry;
      if (about !== null && !has(about.type, about.slug)) {
        problems.push(missing(id, 'about', about.type, about.slug));
      }
      break;
    }
  }
  problems.push(...replacesItself(libraryEntry, id.slice(entryIdPrefix(packId, type).length)));
  problems.push(...classHolderProblems(libraryEntry));
  return [...problems, ...rulesDataProblems(libraryEntry, lookup)];
}

const spellListsOf = (libraryEntry: LibraryEntry) =>
  effectListsOf(libraryEntry.entry).flatMap((list) => list.flatMap((effect) => (effect.kind === 'spellList' ? [effect] : [])));

// A spell list widens the list of the class holding it, and a cantrip swap replaces a cantrip that class knows, so both
// need a class to hold them.
function classHolderProblems(libraryEntry: LibraryEntry): string[] {
  const holder = libraryEntry.type === 'feature' ? libraryEntry.entry.owner.type : libraryEntry.type;
  if (holder === 'class' || holder === 'subclass') {
    return [];
  }
  const effects = effectListsOf(libraryEntry.entry).flat();
  return [
    ...(effects.some((effect) => effect.kind === 'spellList') ? ['a spellList'] : []),
    ...(effects.some((effect) => effect.kind === 'swap' && effect.of === SWAP_CANTRIPS) ? ['a cantrip swap'] : []),
  ].map((what) => `${libraryEntry.id}: has ${what}, which only a class, a subclass or their features can hold.`);
}

// Listed spells are soft references: a list spans books, and a spell no installed pack has is left out.
export function missingListedSpells(packs: readonly PackFile[]): string[] {
  const entries = packs.flatMap(libraryEntriesOf);
  const spells = new Set(entries.flatMap(({ id, packId, type }) => (type === 'spell' ? [id.slice(entryIdPrefix(packId, type).length)] : [])));
  return entries.flatMap((libraryEntry) =>
    spellListsOf(libraryEntry).flatMap((list) =>
      (list.spells ?? [])
        .filter((slug) => !spells.has(slug))
        .map((slug) => `${libraryEntry.id}: spellList names spell "${slug}", which no pack has.`),
    ),
  );
}

// References resolve in any core pack, a feature's parent in its own pack first.
export function coreRulesProblems(packs: readonly PackFile[]): string[] {
  const entries = packs.flatMap(libraryEntriesOf);
  const slugs = new Set(entries.map(({ id, packId, type }) => typedSlug(type, id.slice(entryIdPrefix(packId, type).length))));
  const has: Has = (type, slug) => slugs.has(typedSlug(type, slug));
  const features = new Map<string, FeatureEntry>();
  for (const libraryEntry of entries) {
    if (libraryEntry.type === 'feature') {
      features.set(libraryEntry.id, libraryEntry.entry);
    }
  }
  const featureOf: FeatureOf = (packId, slug) =>
    features.get(`${entryIdPrefix(packId, 'feature')}${slug}`) ??
    packs.map((pack) => features.get(`${entryIdPrefix(pack.id, 'feature')}${slug}`)).find((found) => found !== undefined);
  const rules = new Set(packs.flatMap((pack) => pack.optionalRules.map((rule) => rule.id)));
  const idsOf = (kind: 'resource' | 'choose', among: readonly LibraryEntry[]) =>
    new Set(
      among.flatMap(({ id, packId, type, entry }) => {
        const slug = id.slice(entryIdPrefix(packId, type).length);
        return effectListsOf(entry).flatMap((list) => list.flatMap((effect) => (effect.kind === kind ? [`${slug}#${effect.id}`] : [])));
      }),
    );
  const resources = idsOf('resource', entries);
  const stateLines = new Map<string, Set<string>>();
  for (const libraryEntry of entries) {
    const { id, packId, type, entry } = libraryEntry;
    const slug = id.slice(entryIdPrefix(packId, type).length);
    for (const state of referableOf(libraryEntry, 'state')) {
      const key = `${slug}#${state.id}`;
      stateLines.set(key, new Set([...(stateLines.get(key) ?? []), ...lineNames(entry)]));
    }
  }
  const states = new Set(stateLines.keys());
  const choices = idsOf('choose', entries);
  // Named as states are, so never on an item.
  const holders = entries.filter(({ type }) => referenceHolderTypes('state').includes(type));
  const keysOf = (holds: (effect: Effect) => effect is Extract<Effect, { kind: 'companion' | 'state' }>) =>
    holders.flatMap(({ id, packId, type, entry }) => {
      const slug = id.slice(entryIdPrefix(packId, type).length);
      return entry.effects.flatMap((effect) => (holds(effect) ? [`${slug}#${effect.id}`] : []));
    });
  const summons = entries.flatMap((libraryEntry) =>
    libraryEntry.type === 'spell' && libraryEntry.entry.summons !== undefined
      ? [`${libraryEntry.id.slice(entryIdPrefix(libraryEntry.packId, 'spell').length)}#${libraryEntry.entry.summons.id}`]
      : [],
  );
  const creatureHolders = new Set([...keysOf(holdsCreatures), ...summons]);
  const forms = new Set(keysOf(isForm));
  const broughtUp = new Set([...keysOf(isStandingCompanion), ...summons]);
  const parents = new Set(
    entries.flatMap((libraryEntry) =>
      libraryEntry.type === 'feature' && libraryEntry.entry.parent !== null ? [libraryEntry.entry.parent] : [],
    ),
  );
  const kinds = new Map(
    entries.map(({ id, packId, type, entry }) => [
      typedSlug(type, id.slice(entryIdPrefix(packId, type).length)),
      new Set(entry.effects.map((effect) => effect.kind)),
    ]),
  );
  const ownKinds: OwnKinds = (type, slug) => kinds.get(typedSlug(type, slug));
  const spellLevels = new Map<string, number>();
  for (const { id, packId, type, entry } of entries) {
    const slug = id.slice(entryIdPrefix(packId, type).length);
    if (type === 'spell' && !spellLevels.has(slug)) {
      spellLevels.set(slug, entry.level);
    }
  }
  const lookup: Lookup = { has, featureOf, rules, resources, states, stateLines, parents, choices, creatureHolders, forms, broughtUp, ownKinds, spellLevels };

  const problems = entries.flatMap((libraryEntry) => entryProblems(libraryEntry, lookup));
  const namedBy = new Map<string, string>();
  for (const libraryEntry of entries) {
    const { id, packId, type, entry } = libraryEntry;
    if (type === 'feature') {
      continue;
    }
    const key = nameKey(libraryEntry);
    const first = namedBy.get(key);
    if (first === undefined) {
      namedBy.set(key, id);
    } else if (packIdOf(first) !== packId) {
      problems.push(`${id}: ${type} "${entry.name}" is also ${first}.`);
    }
  }
  return problems;
}
