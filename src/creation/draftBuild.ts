import { sameRef, type Build, type BuildClass } from '@/domain/character';
import { isSize, SENSES, type ChoiceSpec, type EquipmentPiece, type Size, type SpellSchools } from '@/domain/effects';
import {
  atLevelOne,
  draftCharacter,
  equipmentChoicePrefix,
  levelsUpTo,
  ownerPart,
  PREVIEW_SCORE,
  previewScores,
  startingArms,
  startLevelOf,
  unavailableParts,
  type Draft,
  type DraftBuild,
  type DraftPreview,
  type PickCount,
  type SpellPicks,
} from '@/domain/draft';
import { slugOf, subraceChain, subraceLevels, subracesUnder, type Library, type SubraceLevel } from '@/domain/library';
import { libraryRefOf, packIdOf, type EntryType, type LibraryEntry, type LibraryEntryOf, type LibraryRef, type SpellSchool } from '@/domain/pack';
import { ABILITIES, type Ability } from '@/rules/abilities';
import { DEFAULT_POINT_BUY_BUDGET } from '@/rules/abilityMethods';
import { derive, type DerivedSpell, type OpenChoice, type Sheet } from '@/rules/derive';
import { alsoFrom, listGrants, proficiencyGrants, TOOL_PICK_PREFIX, isSkill, type BuildGrant } from '@/rules/deriveProficiencies';
import { featureKey, resolveBuild, type ResolvedClass } from '@/rules/deriveSources';
import type { SkillId } from '@/rules/skills';
import { schoolFits } from '@/rules/spellbook';
import { onSpellList, widenedList } from '@/rules/spellList';

// The campaign's library as the guide uses it: lookups, and the entries to list options from.
export interface Rules {
  library: Library;
  entries: readonly LibraryEntry[];
}

export type BuildPart = 'basics' | 'class' | 'background' | 'spells';

export type OptionLabel =
  | { kind: 'skill'; skill: SkillId }
  | { kind: 'ability'; ability: Ability }
  | { kind: 'size'; size: Size }
  | { kind: 'name'; name: string }
  | { kind: 'slug'; slug: string };

export interface ChoiceOption {
  id: string;
  label: OptionLabel;
}

type SpellSpec = Extract<ChoiceSpec, { type: 'spell' }>;
type CategoryPiece = Extract<EquipmentPiece, { kind: 'category' }>;

// The draft as the level 1 sheet it finishes into.
export function draftSheet(draft: Draft, build: DraftBuild, library: Library): Sheet {
  return derive(draftCharacter(draft, build, previewScores(draft), draft.updatedAt), library, []);
}

function isSpellChoice(choice: OpenChoice): boolean {
  return choice.spec.type === 'spell';
}

// Only a class list and spell choices have picks; spells a race simply grants show on the sheet after Finish.
export function spellPicksOf(sheet: Sheet): SpellPicks | null {
  const choices = sheet.allChoices.filter(isSpellChoice);
  const lines = sheet.spellcasting.filter((line) => line.list !== null);
  if (lines.length === 0 && choices.length === 0) {
    return null;
  }
  const counts: { have: number; max: number }[] = [
    ...lines.flatMap((line) =>
      [line.cantripsKnown, line.spellsKnown, line.book === null ? null : { have: line.book.have - line.book.granted, max: line.book.free }].filter((table) => table !== null),
    ),
    ...choices.map((choice) => ({ have: choice.picked.length, max: choice.count })),
  ];
  return {
    ...sumCounts(counts.map(({ have, max }) => countOf(have, max))),
    picked: counts.reduce((sum, { have }) => sum + have, 0),
  };
}

function countOf(picked: number, count: number): PickCount {
  return { open: Math.max(0, count - picked), over: Math.max(0, picked - count) };
}

function sumCounts(counts: readonly PickCount[]): PickCount {
  return counts.reduce((sum, count) => ({ open: sum.open + count.open, over: sum.over + count.over }), { open: 0, over: 0 });
}

// A subclass the class gains at level 1 is picked here or never, since the level-ups offer it only at its own level.
function subclassOpen(build: DraftBuild, library: Library): number {
  const [buildClass] = build.classes;
  if (buildClass === undefined || buildClass.subclass !== null) {
    return 0;
  }
  const entry = library.get(buildClass.class);
  return entry?.type === 'class' && entry.entry.progression.subclassLevel <= 1 ? 1 : 0;
}

export function previewOf(sheet: Sheet, build: DraftBuild, library: Library): DraftPreview {
  const grants = buildGrants(build, library);
  const partCount = (part: BuildPart) => sumCounts(partChoices(sheet, build, part).map((choice) => choicePickCount(choice, alsoFrom(choice, grants))));
  const classCount = partCount('class');
  return {
    spellPicks: spellPicksOf(sheet),
    choices: {
      basics: partCount('basics'),
      class: { ...classCount, open: classCount.open + subclassOpen(build, library) },
      background: partCount('background'),
    },
    unavailable: unavailableParts(build, sheet.warnings, sheet.allChoices),
    hasArms: startingArms(build, library).length > 0,
  };
}

function heldSubraces(build: DraftBuild, library: Library): LibraryEntryOf<'subrace'>[] {
  const stored = build.race?.subrace ?? null;
  const subrace = stored === null ? undefined : library.get(stored);
  return subrace?.type === 'subrace' ? subraceChain(subrace, (slug) => library.bySlug('subrace', slug)) : [];
}

export function racialIds(build: DraftBuild, library: Library): string[] {
  if (build.race === null) {
    return [];
  }
  const { race, subrace } = build.race;
  const held = heldSubraces(build, library).map((each) => each.id);
  return [race.entryId, ...(held.length === 0 && subrace !== null ? [subrace.entryId] : held)];
}

interface SubracePick extends Omit<SubraceLevel, 'none'> {
  none: LibraryRef | null;
}

// The subraces under the race, then under each picked subrace that has subraces of its own.
export function subracePicks(build: DraftBuild, { library, entries }: Rules): SubracePick[] {
  const race = build.race === null ? undefined : library.get(build.race.race);
  if (build.race === null || race?.type !== 'race') {
    return [];
  }
  const chain = build.race.subrace === null ? null : heldSubraces(build, library);
  return subraceLevels(race, chain, (parent) => subracesUnder(entries, parent)).map(({ none, ...level }) => ({
    ...level,
    none: none === null ? null : libraryRefOf(none),
  }));
}

// Each choice belongs to the part of the entry that offers it, a picked feat's choices to the part whose choice picked
// the feat; spell choices all go to the Spells part.
export function choicePart(choice: OpenChoice, build: DraftBuild, choices: readonly OpenChoice[]): BuildPart | null {
  return isSpellChoice(choice) ? 'spells' : ownerPart(build, choice.source.id, choices);
}

export function partChoices(sheet: Sheet, build: DraftBuild, part: BuildPart): OpenChoice[] {
  return sheet.allChoices.filter((choice) => choicePart(choice, build, sheet.allChoices) === part);
}

// Tasha's Cauldron p. 8, Customizing Your Origin: racial increases moved to other scores can't land on the same one.
export function bonusMoveRefused(sheet: Sheet, racial: readonly string[], key: string, target: Ability): boolean {
  return sheet.abilityBreakdown[target].parts.some((part) => part.key !== key && racial.includes(part.source.id));
}

// The ability a racial bonus names in its entry, from its key `${entryId}#${effectIndex}`.
export function bonusHome(library: Library, key: string): Ability | null {
  const split = key.lastIndexOf('#');
  const entryId = key.slice(0, split);
  const entry = library.get({ packId: packIdOf(entryId), entryId });
  const effect = entry?.entry.effects[Number(key.slice(split + 1))];
  return effect?.kind === 'abilityBonus' ? effect.ability : null;
}

// Picking the race or class already held keeps everything picked for it.
export function withRace(build: DraftBuild, race: LibraryRef): DraftBuild {
  if (build.race !== null && sameRef(build.race.race, race)) {
    return build;
  }
  return { ...build, race: { race, subrace: null, label: null } };
}

export function withSubrace(build: DraftBuild, subrace: LibraryRef | null): DraftBuild {
  return build.race === null ? build : { ...build, race: { ...build.race, subrace } };
}

export function withRaceLabel(build: DraftBuild, label: string): DraftBuild {
  return build.race === null ? build : { ...build, race: { ...build.race, label: label === '' ? null : label } };
}

// A new class keeps the starting level and starts its own equipment, gold and spells afresh.
export function withClass(build: DraftBuild, ref: LibraryRef): DraftBuild {
  const [held] = build.classes;
  if (held !== undefined && sameRef(held.class, ref)) {
    return build;
  }
  return {
    ...build,
    classes: [{ class: ref, subclass: null, levels: levelsUpTo(startLevelOf(build)), spellsKnown: [] }],
    equipmentChoices: {},
    startingGold: null,
    equipAtStart: {},
  };
}

export function withSubclass(build: DraftBuild, subclass: LibraryRef | null): DraftBuild {
  return { ...build, classes: build.classes.map((buildClass, index) => (index === 0 ? { ...buildClass, subclass } : buildClass)) };
}

export function withStartLevel(build: DraftBuild, level: number): DraftBuild {
  return { ...build, classes: build.classes.map((buildClass, index) => (index === 0 ? { ...buildClass, levels: levelsUpTo(level) } : buildClass)) };
}

export function withBackground(build: DraftBuild, background: LibraryRef): DraftBuild {
  return { ...build, background };
}

function without<V>(record: Readonly<Record<string, V>>, key: string): Record<string, V> {
  return Object.fromEntries(Object.entries(record).filter(([held]) => held !== key));
}

export function withPicks<B extends Pick<Build, 'picks'>>(build: B, key: string, ids: readonly string[]): B {
  return { ...build, picks: ids.length === 0 ? without(build.picks, key) : { ...build.picks, [key]: [...ids] } };
}

// A class's cantrips or spells known replace its known spells of that kind; every other choice keeps its picks by key.
export function withChoicePicks(build: Build, choice: Pick<OpenChoice, 'key' | 'classId' | 'classSpells' | 'picked'>, ids: readonly string[]): Build {
  if (choice.classSpells === null) {
    return withPicks(build, choice.key, ids);
  }
  return {
    ...build,
    classes: build.classes.map((buildClass) =>
      buildClass.class.entryId === choice.classId
        ? { ...buildClass, spellsKnown: [...buildClass.spellsKnown.filter((slug) => !choice.picked.includes(slug)), ...ids] }
        : buildClass,
    ),
  };
}

export function pickToggled(current: readonly string[], id: string, picked: boolean): string[] {
  const others = current.filter((held) => held !== id);
  return picked ? [...others, id] : others;
}

export function withPick(build: DraftBuild, key: string, id: string, picked: boolean): DraftBuild {
  return withPicks(build, key, pickToggled(build.picks[key] ?? [], id, picked));
}

// The item for one of a category piece's picks: a pick past the ones held is added, the same item may come twice.
export function withItemPick(build: DraftBuild, key: string, index: number, slug: string): DraftBuild {
  const current = build.picks[key] ?? [];
  return withPicks(build, key, index < current.length ? current.map((held, at) => (at === index ? slug : held)) : [...current, slug]);
}

export function withSpellKnown(build: DraftBuild, slug: string, known: boolean): DraftBuild {
  return {
    ...build,
    classes: build.classes.map((buildClass, index) => {
      if (index !== 0) {
        return buildClass;
      }
      const others = buildClass.spellsKnown.filter((held) => held !== slug);
      return { ...buildClass, spellsKnown: known ? [...others, slug] : others };
    }),
  };
}

export function withBonusTarget(build: DraftBuild, key: string, target: Ability, home: Ability): DraftBuild {
  return {
    ...build,
    abilityBonusTargets: target === home ? without(build.abilityBonusTargets, key) : { ...build.abilityBonusTargets, [key]: target },
  };
}

// Choosing another option forgets the items picked for the old option's category pieces.
export function withEquipmentChoice(build: DraftBuild, classEntryId: string, choiceId: string, index: number): DraftBuild {
  const prefix = equipmentChoicePrefix(classEntryId, choiceId);
  return {
    ...build,
    equipmentChoices: { ...build.equipmentChoices, [choiceId]: index },
    picks: Object.fromEntries(Object.entries(build.picks).filter(([key]) => !key.startsWith(prefix))),
  };
}

export function withStartingGold(build: DraftBuild, gold: number | null): DraftBuild {
  return { ...build, startingGold: gold };
}

export function withEquipAtStart(build: DraftBuild, key: string, equipped: boolean): DraftBuild {
  return { ...build, equipAtStart: { ...build.equipAtStart, [key]: equipped } };
}

export function withRemoved(build: DraftBuild, key: string, removed: boolean): DraftBuild {
  const others = build.removed.filter((held) => held !== key);
  return { ...build, removed: removed ? [...others, key] : others };
}

function entryIdOfKey(key: string): string {
  return key.slice(0, key.indexOf('#'));
}

const PLACEHOLDER_SCORES = Object.fromEntries(ABILITIES.map((ability) => [ability, PREVIEW_SCORE])) as Record<Ability, number>;

// A subclass of another class or one gained after level 1, and known spells the class can't cast at level 1, are
// left over from an earlier pick. Content the library lacks stays, so the guide shows it as missing.
function prunedClass(buildClass: BuildClass, resolved: ResolvedClass | undefined, library: Library): BuildClass {
  if (resolved === undefined) {
    return buildClass;
  }
  const { entry, subclass } = resolved;
  const subclassFits = subclass === null || (subclass.entry.class === slugOf(entry) && entry.entry.progression.subclassLevel <= 1);
  const casting = subclassFits ? resolved.spellcasting : entry.entry.progression.spellcasting;
  const spellsKnown = buildClass.spellsKnown.filter((slug) => {
    const spell = library.bySlug('spell', slug);
    return (
      spell === undefined ||
      (casting !== null && casting.startsAt <= 1 && (spellLevelOffers(true, 0, spell) || spellLevelOffers(false, 1, spell)))
    );
  });
  return { ...buildClass, subclass: subclassFits ? buildClass.subclass : null, spellsKnown };
}

// Drops the picks, moved bonuses and removed grants or features of entries the build no longer holds, and stale class
// picks, so a changed race, class or option leaves nothing behind.
function fullOf(build: DraftBuild): Build {
  return { ...atLevelOne(build), baseScores: PLACEHOLDER_SCORES, abilityMethod: 'manual', pointBuyBudget: DEFAULT_POINT_BUY_BUDGET };
}

export function prunedBuild(build: DraftBuild, library: Library): DraftBuild {
  const { classes: resolvedClasses } = resolveBuild(fullOf(build), library, []);
  const classes = build.classes.map((buildClass) =>
    prunedClass(
      buildClass,
      resolvedClasses.find((each) => sameRef(each.build.class, buildClass.class)),
      library,
    ),
  );
  const full = fullOf({ ...build, classes });
  const { sources, struck } = resolveBuild(full, library, []);
  const held = new Set(sources.map((source) => source.entry.id));
  const kept = <V>(record: Readonly<Record<string, V>>) =>
    Object.fromEntries(Object.entries(record).filter(([key]) => held.has(entryIdOfKey(key))));
  const { tools, languages, armor, weapons } = listGrants(full, sources, library);
  const strikable = new Set([
    ...[...tools, ...languages, ...armor, ...weapons].map((grant) => grant.key),
    ...struck.map(({ entry }) => featureKey(entry.id)),
  ]);
  const arms = new Set(startingArms(build, library).map((arm) => arm.key));
  return {
    ...build,
    classes,
    picks: kept(build.picks),
    abilityBonusTargets: kept(build.abilityBonusTargets),
    removed: build.removed.filter((key) => strikable.has(key)),
    equipAtStart: Object.fromEntries(Object.entries(build.equipAtStart).filter(([key]) => arms.has(key))),
  };
}

function named(type: EntryType, slug: string, library: Library): ChoiceOption {
  const entry = library.bySlug(type, slug);
  return { id: slug, label: entry === undefined ? { kind: 'slug', slug } : { kind: 'name', name: entry.entry.name } };
}

function ofType(entries: readonly LibraryEntry[], keep: (entry: LibraryEntry) => boolean): string[] {
  return [...new Set(entries.filter(keep).map(slugOf))];
}

function offeredIds(spec: ChoiceSpec, derived: string[] | null, entries: readonly LibraryEntry[]): string[] {
  if (derived !== null) {
    return derived;
  }
  switch (spec.type) {
    case 'tool': {
      const { from } = spec;
      return Array.isArray(from) ? from : ofType(entries, (entry) => entry.type === 'tool' && entry.entry.category === from.category);
    }
    case 'language': {
      const { from } = spec;
      if (Array.isArray(from)) {
        return from;
      }
      return ofType(entries, (entry) => entry.type === 'language' && (from === 'any' || entry.entry.kind === from.kind));
    }
    case 'weapon': {
      const { from } = spec;
      return Array.isArray(from) ? from : ofType(entries, (entry) => entry.type === 'item' && entry.entry.weapon?.class === from);
    }
    default:
      return [];
  }
}

function optionOf(spec: ChoiceSpec, id: string, library: Library): ChoiceOption {
  switch (spec.type) {
    case 'skill':
      return isSkill(id) ? { id, label: { kind: 'skill', skill: id } } : { id, label: { kind: 'name', name: id } };
    case 'ability': {
      const ability = ABILITIES.find((each) => each === id);
      return ability === undefined ? { id, label: { kind: 'name', name: id } } : { id, label: { kind: 'ability', ability } };
    }
    case 'expertise':
      if (isSkill(id)) {
        return { id, label: { kind: 'skill', skill: id } };
      }
      return { ...named('tool', id.slice(TOOL_PICK_PREFIX.length), library), id };
    case 'tool':
      return named('tool', id, library);
    case 'language':
      return named('language', id, library);
    case 'weapon':
      return named('item', id, library);
    case 'feature':
      return named('feature', id, library);
    case 'feat':
      return named('feat', id, library);
    case 'size':
      return isSize(id) ? { id, label: { kind: 'size', size: id } } : { id, label: { kind: 'name', name: id } };
    case 'spell':
      return named('spell', id, library);
  }
}

// A skill, tool, language or weapon the sheet already has from somewhere else.
function heldElsewhere(spec: ChoiceSpec, id: string, sheet: Sheet): boolean {
  const granted = (entries: readonly { key: string | null }[], key: string) => entries.some((entry) => entry.key === key);
  const { tools, languages, weapons } = sheet.proficiencies;
  switch (spec.type) {
    case 'skill':
      return isSkill(id) && sheet.skills[id].source !== null && sheet.skills[id].level !== 'none';
    case 'tool':
      return granted(tools, `${TOOL_PICK_PREFIX}${id}`);
    case 'language':
      return granted(languages, `language:${id}`);
    case 'weapon':
      return granted(weapons, `weapon:${id}`);
    default:
      return false;
  }
}

// What a choice offers, in the library's order, less what the character already has, plus anything picked that it no
// longer offers so it can be undone.
export function choiceOptions(choice: OpenChoice, { library, entries }: Rules, sheet: Sheet): ChoiceOption[] {
  const offered = offeredIds(choice.spec, choice.options, entries).filter(
    (id) => choice.picked.includes(id) || !heldElsewhere(choice.spec, id, sheet),
  );
  const ids = [...offered, ...choice.picked.filter((id) => !offered.includes(id))];
  return ids.map((id) => optionOf(choice.spec, id, library));
}

export function buildGrants(build: DraftBuild, library: Library): BuildGrant[] {
  return grantsOf(fullOf(build), library);
}

// The same over every level the build holds, as the sheet and the level-up see it.
export function grantsOf(build: Build, library: Library): BuildGrant[] {
  return proficiencyGrants(build, resolveBuild(build, library, []).sources);
}

// A pick something else also gives is wasted, so it counts as open until it is swapped.
export function choicePickCount(choice: OpenChoice, also: ReadonlyMap<string, string>): PickCount {
  return countOf(choice.picked.filter((id) => !also.has(id)).length, choice.count);
}

// A pick past the count takes the place of a wasted pick, so the stored picks don't outgrow the choice.
export function choicePickToggled(choice: OpenChoice, also: ReadonlyMap<string, string>, id: string, picked: boolean): string[] {
  const toggled = pickToggled(choice.picked, id, picked);
  const wasted = choice.picked.find((held) => held !== id && also.has(held));
  if (!picked || wasted === undefined || toggled.length <= choice.count) {
    return toggled;
  }
  return choice.picked.map((held) => (held === wasted ? id : held));
}

// A tick in a full one-pick choice replaces its pick, so changing it takes one tick.
export function choicePickReplaced(choice: OpenChoice, also: ReadonlyMap<string, string>, id: string, picked: boolean): string[] {
  return picked && choice.count === 1 && choicePickCount(choice, also).open === 0 ? [id] : choicePickToggled(choice, also, id, picked);
}

export function withChoicePick(build: DraftBuild, choice: OpenChoice, library: Library, id: string, picked: boolean): DraftBuild {
  return withPicks(build, choice.key, choicePickToggled(choice, alsoFrom(choice, buildGrants(build, library)), id, picked));
}

// The class or background skill choice a skill ticked on the Proficiencies part fills, or the one whose pick an untick
// takes back. Without one the tick is a hand mark.
export function skillChoiceFor(sheet: Sheet, build: DraftBuild, library: Library, skill: SkillId, on: boolean): OpenChoice | undefined {
  const grants = on ? buildGrants(build, library) : [];
  return sheet.allChoices.find((choice) => {
    const part = choicePart(choice, build, sheet.allChoices);
    if (choice.spec.type !== 'skill' || (part !== 'class' && part !== 'background')) {
      return false;
    }
    if (!on) {
      return choice.picked.includes(skill);
    }
    return choicePickCount(choice, alsoFrom(choice, grants)).open > 0 && (choice.options ?? []).includes(skill);
  });
}

export function spellChoiceOffers(
  spec: SpellSpec,
  entry: LibraryEntry,
  lists: Parameters<typeof widenedList>[0],
  classId: string | null,
): boolean {
  if (entry.type !== 'spell') {
    return false;
  }
  const { from } = spec;
  if (Array.isArray(from)) {
    return from.includes(slugOf(entry));
  }
  const { level, school, ritual } = entry.entry;
  return (
    level >= (from.minLevel ?? 0) &&
    level <= from.maxLevel &&
    (from.list === undefined || onSpellList(widenedList(lists, classId, from.list), entry)) &&
    (from.school === undefined || from.school.includes(school)) &&
    (from.ritual !== true || ritual)
  );
}

// Cantrips, or spells from 1st level up to maxLevel, of any spell list: the picker narrows to the class list.
export function spellLevelOffers(cantrips: boolean, maxLevel: number, entry: LibraryEntry): boolean {
  if (entry.type !== 'spell') {
    return false;
  }
  return cantrips ? entry.entry.level === 0 : entry.entry.level >= 1 && entry.entry.level <= maxLevel;
}

// Cantrips have no school limit (PHB p. 75, Eldritch Knight: any wizard cantrips).
export function spellSchoolOffers(schools: SpellSchools | null, left: number, entry: LibraryEntry): boolean {
  return entry.type !== 'spell' || entry.entry.level === 0 || schoolFits(schools, left, entry.entry.school);
}

// The schools of the spells of 1st level and up among these, the ones the library has.
export function knownSchools(slugs: readonly string[], library: Library): SpellSchool[] {
  return slugs.flatMap((slug) => {
    const spell = library.bySlug('spell', slug);
    return spell === undefined || spell.entry.level === 0 ? [] : [spell.entry.school];
  });
}

export function spellHeldElsewhere(spells: readonly Pick<DerivedSpell, 'slug'>[], own: readonly string[], slug: string): boolean {
  return !own.includes(slug) && spells.some((spell) => spell.slug === slug);
}

// The highest spell level the sheet has slots for.
export function highestSpellLevel(sheet: Sheet): number {
  const slotLevel = sheet.spellSlots.reduce((highest, count, index) => (count > 0 ? index + 1 : highest), 0);
  return Math.max(slotLevel, sheet.pactSlots.count > 0 ? sheet.pactSlots.level : 0);
}

export function categoryTypes(piece: CategoryPiece): EntryType[] {
  return 'category' in piece && (piece.category === 'instrument' || piece.category === 'artisan-tools') ? ['tool'] : ['item'];
}

// Holy symbol, arcane focus and druidic focus offer every focus item; focusKindKeep narrows them to their own kind.
export function categoryOffers(piece: CategoryPiece, entry: LibraryEntry): boolean {
  if ('weapon' in piece) {
    const weapon = entry.type === 'item' ? entry.entry.weapon : null;
    return weapon !== null && weapon.class === piece.weapon && (piece.range === undefined || weapon.range === piece.range);
  }
  switch (piece.category) {
    case 'instrument':
      return entry.type === 'tool' && entry.entry.category === 'instrument';
    case 'artisan-tools':
      return entry.type === 'tool' && entry.entry.category === 'artisan';
    default:
      return entry.type === 'item' && entry.entry.category === 'focus';
  }
}

export function focusKindKeep(piece: CategoryPiece): ((entry: LibraryEntry) => boolean) | null {
  if ('weapon' in piece) {
    return null;
  }
  const kind = piece.category;
  switch (kind) {
    case 'holy-symbol':
    case 'arcane-focus':
    case 'druidic-focus':
      return (entry) => entry.type === 'item' && entry.entry.focus === kind;
    default:
      return null;
  }
}

export interface Granted {
  skills: SkillId[];
  names: string[];
  senses: { sense: (typeof SENSES)[number]; range: number }[];
}

// What the entries with these ids grant on the preview sheet, for the read-only lists of the race and background parts.
export function grantedBy(sheet: Sheet, ids: readonly string[]): Granted {
  const from = (source: { id: string } | null) => source !== null && ids.includes(source.id);
  const { tools, languages, armor, weapons } = sheet.proficiencies;
  return {
    skills: Object.entries(sheet.skills).flatMap(([skill, value]) => (isSkill(skill) && from(value.source) && value.level !== 'none' ? [skill] : [])),
    names: [...tools, ...languages, ...armor, ...weapons].filter((entry) => from(entry.source)).map((entry) => entry.name),
    senses: sheet.senses.flatMap(({ sense, range, source }) => {
      const known = SENSES.find((each) => each === sense);
      return known !== undefined && from(source) ? [{ sense: known, range }] : [];
    }),
  };
}
