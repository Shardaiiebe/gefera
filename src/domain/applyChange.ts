import { ABILITIES, type Ability } from '@/rules/abilities';
import { derive, type Sheet } from '@/rules/derive';
import { listGrants, withoutLostGrants } from '@/rules/deriveProficiencies';
import { hasMissingContent, resolveBuild } from '@/rules/deriveSources';
import { materialize, materializeWithSheet, type Materialized } from '@/rules/materialize';
import { SKILL_IDS } from '@/rules/skills';
import {
  buildLevelCount,
  CHARACTER_LIMITS,
  emptyOverrides,
  newBuild,
  sameRef,
  type Build,
  type BuildClass,
  type Character,
  type CharacterChange,
  type CharacterWithoutSnapshot,
  type LevelUp,
  type ManualToggle,
  type OverrideChange,
  type Overrides,
  type PlayBuildChange,
  type Proficiencies,
  type ProficiencyChange,
  type SpellSwap,
} from './character';
import type { Item } from './inventory';
import { slugOfId, type Library } from './library';
import { spellFromEntry } from './libraryCopy';
import { listSlugOf, listSpellId, preparedAs, returnsToList, withListSpell, withPrepared } from './listSpells';
import { clampUsed, settledDeathSaves, withPlayState, type Resource, type Spell } from './play';

// With the library, an automated character's stored numbers follow its build after every change; without it (an
// import, a screen that holds no library) the stored values stay as they are.
export interface ChangeContext {
  library: Library;
  items: readonly Item[];
}

export function applyChange(character: Character, change: CharacterChange, context?: ChangeContext): Character {
  return applyChangeWithSheet(character, change, context).character;
}

// The changed character with the sheet it was derived from, for a write that reads the sheet too; null without the
// library or for a manual character.
export function applyChangeWithSheet(character: Character, change: CharacterChange, context?: ChangeContext): Materialized {
  const { character: applied, sheet } = rederivedWithSheet(changed(character, change, context), context);
  const deathSaves = settledDeathSaves(applied.hitPoints, applied.deathSaves);
  const settled = deathSaves === applied.deathSaves ? applied : { ...applied, deathSaves };
  // Concentration ends at 0 HP (SRD 5.1 page 102), however the HP got there.
  return {
    character: settled.hitPoints.current === 0 && settled.concentration !== null ? { ...settled, concentration: null } : settled,
    sheet,
  };
}

function changed(character: Character, change: CharacterChange, context: ChangeContext | undefined): Character {
  switch (change.field) {
    case 'name':
    case 'race':
    case 'armorClass':
    case 'speed':
    case 'attunementLimit':
    case 'xp':
      return { ...character, [change.field]: change.value };
    case 'coins':
      return { ...character, coins: { ...character.coins, [change.coin]: change.value } };
    case 'classes':
      return { ...character, classes: change.value.map((entry) => ({ ...entry })) };
    case 'abilityScore':
      return { ...character, abilityScores: { ...character.abilityScores, [change.ability]: change.value } };
    case 'saveProficiency':
      return {
        ...character,
        saveProficiencies: { ...character.saveProficiencies, [change.ability]: change.value },
      };
    case 'skill':
      return { ...character, skills: { ...character.skills, [change.skill]: change.value } };
    case 'hitPoints':
      return { ...character, hitPoints: { ...character.hitPoints, [change.part]: change.value } };
    case 'tools':
    case 'proficiencyList':
      return { ...character, proficiencies: applyProficiencyChange(character.proficiencies, change) };
    case 'spells':
    case 'spellSlotMax':
    case 'pactSlots':
    case 'resources':
    case 'hitDiceMax':
      return applyPlayBuildChange(character, change);
    case 'play':
      return withPlayState(character, change.value);
    case 'spellPrepared':
      return {
        ...character,
        spells: withPrepared(character.spells, change.spellId, change.value, change.value ? new Set() : listedSlugs(character, context)),
      };
    case 'prepareListSpell':
      return { ...character, spells: withListSpell(character.spells, change.spell) };
    case 'spellSets':
      return { ...character, spellSets: change.value.map((set) => ({ ...set, spellIds: [...set.spellIds] })) };
    case 'prepareSet':
      return prepareSet(character, change.setId, context);
    case 'details':
      return { ...character, details: { ...change.value } };
    case 'build':
      return {
        ...character,
        build: structuredClone(change.value),
        proficiencies:
          context === undefined || character.build === null
            ? character.proficiencies
            : keptProficiencies(character.proficiencies, character.build, change.value, context),
        lastLevelUp: removesLevels(character.build, change.value) ? null : character.lastLevelUp,
      };
    case 'override':
      return { ...character, overrides: withOverride(character.overrides, change.value) };
    case 'manualToggle':
      return change.value.to === 'manual' ? toManual(character) : toAutomated(character, change.value, context);
    case 'levelUp':
      return levelUp(character, change.value, change.at, context);
    case 'undoLevelUp':
      return character.lastLevelUp === null ? character : { ...character.lastLevelUp.before, lastLevelUp: null };
    default:
      throw new Error(`Unhandled character change: ${JSON.stringify(change satisfies never)}`);
  }
}

function rederivedWithSheet(character: Character, context: ChangeContext | undefined): Materialized {
  return context === undefined ? { character, sheet: null } : materializeWithSheet(character, context.library, context.items);
}

function rederived(character: Character, context: ChangeContext | undefined): Character {
  return rederivedWithSheet(character, context).character;
}

export function applyProficiencyChange(proficiencies: Proficiencies, change: ProficiencyChange): Proficiencies {
  return change.field === 'tools'
    ? { ...proficiencies, tools: change.value.map((tool) => ({ ...tool })) }
    : { ...proficiencies, [change.list]: [...change.value] };
}

function copyResource(resource: Resource): Resource {
  const { recovery: original } = resource;
  const recovery = original.on === 'manual' ? { ...original } : { ...original, amount: { ...original.amount } };
  return clampUsed({ ...resource, recovery }, resource.max);
}

function applyPlayBuildChange(character: Character, change: PlayBuildChange): Character {
  switch (change.field) {
    case 'spells':
      return { ...character, spells: change.value.map((spell): Spell => ({ ...spell })) };
    case 'spellSlotMax':
      return {
        ...character,
        spellSlots: character.spellSlots.map((slot, index) =>
          index === change.level - 1 ? clampUsed({ ...slot, max: change.value }, change.value) : slot,
        ),
      };
    case 'pactSlots':
      return {
        ...character,
        pactSlots: clampUsed({ ...character.pactSlots, count: change.count, level: change.level }, change.count),
      };
    case 'resources':
      return { ...character, resources: change.value.map(copyResource) };
    case 'hitDiceMax':
      return {
        ...character,
        hitDice: {
          ...character.hitDice,
          [change.die]: clampUsed({ ...character.hitDice[change.die], max: change.value }, change.value),
        },
      };
  }
}

// The slugs on the character's class lists, which an unprepared plain list copy goes back to. Preparing changes no
// list, so the lists before the change are the lists after it. A manual sheet, or one without the library, has none.
function listedSlugs(character: Character, context: ChangeContext | undefined): ReadonlySet<string> {
  const { build } = character;
  return context === undefined || build === null
    ? new Set()
    : new Set(derive({ ...character, build }, context.library, context.items).listSpells.map(({ slug }) => slug));
}

// Prepares exactly the set's spells among the levelled ones that aren't always prepared. A list spell the set names
// is stored again from the library while a class's list has it, or prepared on the row that holds it now (a spellbook
// copy), and a plain list copy it doesn't name goes back to the list. Ids of other spells that no longer exist are
// dropped from the set; list ids stay, so a pack switched off for now doesn't empty a set for good.
function prepareSet(character: Character, setId: string, context: ChangeContext | undefined): Character {
  const set = character.spellSets.find((candidate) => candidate.id === setId);
  if (set === undefined) {
    return character;
  }
  const listed = listedSlugs(character, context);
  const stored = set.spellIds.reduce((spells, id) => {
    const slug = listSlugOf(id);
    const entry = slug === null || !listed.has(slug) ? undefined : context?.library.bySlug('spell', slug);
    return entry === undefined ? spells : withListSpell(spells, spellFromEntry(entry, id));
  }, character.spells);
  const existing = new Set(stored.map((spell) => spell.id));
  const spellIds = set.spellIds.filter((id) => existing.has(id) || listSlugOf(id) !== null);
  const chosen = new Set(spellIds);
  const holdsChosen = (spell: Spell) => {
    const listId = spell.libraryRef === null ? null : listSpellId(slugOfId(spell.libraryRef.entryId));
    return listId !== null && chosen.has(listId) && !existing.has(listId);
  };
  return {
    ...character,
    spells: stored.flatMap((spell) => {
      if (spell.level === 0 || spell.alwaysPrepared) {
        return [spell];
      }
      const changed = preparedAs(spell, chosen.has(spell.id) || holdsChosen(spell));
      return returnsToList(changed, listed) ? [] : [changed];
    }),
    spellSets: character.spellSets.map((candidate) => (candidate.id === setId ? { ...candidate, spellIds } : candidate)),
  };
}

function withoutKey<T extends object>(record: T, key: string): T {
  return Object.fromEntries(Object.entries(record).filter(([candidate]) => candidate !== key)) as T;
}

function withEntry<K extends string | number, V>(
  record: Readonly<Partial<Record<K, V>>>,
  key: K,
  value: V | null,
): Partial<Record<K, V>> {
  return value === null ? withoutKey(record, String(key)) : { ...record, [key]: value };
}

function withOverride(overrides: Overrides, change: OverrideChange): Overrides {
  switch (change.key) {
    case 'maxHitPoints':
    case 'armorClass':
    case 'speed':
    case 'initiative':
      return { ...overrides, [change.key]: change.value };
    case 'abilityScore':
      return { ...overrides, abilityScores: withEntry(overrides.abilityScores, change.ability, change.value) };
    case 'saveProficiency':
      return { ...overrides, saveProficiencies: withEntry(overrides.saveProficiencies, change.ability, change.value) };
    case 'skill':
      return { ...overrides, skills: withEntry(overrides.skills, change.skill, change.value) };
    case 'spellSlot':
      return { ...overrides, spellSlots: withEntry(overrides.spellSlots, change.level, change.value) };
    case 'resource':
    case 'spellAttack':
    case 'spellDc': {
      const key = change.key === 'resource' ? 'resources' : change.key;
      return { ...overrides, [key]: withEntry(overrides[key], change.source, change.value) };
    }
  }
}

function unsourced<T extends { source: string | null }>(rows: readonly T[]): T[] {
  return rows.map((row) => (row.source === null ? row : { ...row, source: null }));
}

// The numbers stay as they are and stop following the build.
function toManual(character: Character): Character {
  return {
    ...character,
    build: null,
    overrides: emptyOverrides(),
    lastLevelUp: null,
    resources: unsourced(character.resources),
    spells: unsourced(character.spells),
    formHitPoints: null,
  };
}

// Every class row becomes average-HP levels, and HP, AC, speed and the hand-set marks become overrides so nothing on
// the sheet jumps. With the library the base scores are the current ones minus the bonuses the rules add, an override
// equal to what the rules give is not kept, and hand-made resources and spells the rules now grant are dropped;
// without it the current scores are the base.
function toAutomated(
  character: Character,
  toggle: Extract<ManualToggle, { to: 'automated' }>,
  context: ChangeContext | undefined,
): Character {
  const build = buildFrom(character, toggle);
  const skills = Object.fromEntries(Object.entries(character.skills).filter(([, level]) => level !== 'none'));
  const saveProficiencies = Object.fromEntries(Object.entries(character.saveProficiencies).filter(([, on]) => on));
  const automated: Character = {
    ...character,
    build,
    overrides: {
      ...emptyOverrides(),
      maxHitPoints: character.hitPoints.max,
      armorClass: character.armorClass,
      speed: character.speed,
      skills,
      saveProficiencies,
    },
    lastLevelUp: null,
  };
  if (context === undefined) {
    return automated;
  }
  const { abilityBreakdown } = derive({ ...automated, build }, context.library, context.items);
  const baseScores = Object.fromEntries(
    ABILITIES.map((ability) => {
      const bonus = abilityBreakdown[ability].parts.reduce((sum, part) => sum + part.bonus, 0);
      return [ability, Math.max(CHARACTER_LIMITS.abilityScore.min, character.abilityScores[ability] - bonus)];
    }),
  ) as Record<Ability, number>;
  const based = { ...automated, build: { ...build, baseScores } };
  const calculated = derive({ ...based, overrides: emptyOverrides() }, context.library, context.items);
  const derived = materialize({ ...based, overrides: neededOverrides(based.overrides, calculated) }, context.library, context.items);
  return { ...derived, resources: withoutDuplicates(derived.resources), spells: withoutDuplicates(derived.spells) };
}

function neededOverrides(overrides: Overrides, calculated: Sheet): Overrides {
  const unlessCalculated = (value: number | null, rules: number) => (value === rules ? null : value);
  return {
    ...overrides,
    maxHitPoints: unlessCalculated(overrides.maxHitPoints, calculated.maxHitPoints.value),
    armorClass: unlessCalculated(overrides.armorClass, calculated.armorClass.value),
    speed: unlessCalculated(overrides.speed, calculated.speed.value),
    skills: Object.fromEntries(
      SKILL_IDS.flatMap((skill) => {
        const level = overrides.skills[skill];
        return level === undefined || level === calculated.skills[skill].level ? [] : [[skill, level]];
      }),
    ),
    saveProficiencies: Object.fromEntries(
      ABILITIES.flatMap((ability) => {
        const on = overrides.saveProficiencies[ability];
        return on === undefined || on === calculated.saves[ability].proficient ? [] : [[ability, on]];
      }),
    ),
  };
}

const nameKey = (name: string) => name.trim().toLowerCase();

function withoutDuplicates<T extends { name: string; source: string | null }>(rows: readonly T[]): T[] {
  const derived = new Set(rows.filter((row) => row.source !== null).map((row) => nameKey(row.name)));
  return rows.filter((row) => row.source !== null || !derived.has(nameKey(row.name)));
}

function buildFrom(character: Character, toggle: Extract<ManualToggle, { to: 'automated' }>): Build {
  let characterLevel = 0;
  const classes: BuildClass[] = toggle.classes.map((pick, index) => ({
    class: { ...pick.class },
    subclass: pick.subclass === null ? null : { ...pick.subclass },
    levels: Array.from({ length: character.classes[index]?.level ?? 1 }, () => {
      characterLevel += 1;
      return { characterLevel, hitPoints: characterLevel === 1 ? { kind: 'max' as const } : { kind: 'average' as const }, improvement: null };
    }),
    spellsKnown: [...pick.spellsKnown],
  }));
  return {
    ...newBuild(character.abilityScores),
    race: toggle.race === null ? null : structuredClone(toggle.race),
    background: toggle.background === null ? null : { ...toggle.background },
    classes,
    picks: Object.fromEntries(Object.entries(toggle.picks).map(([key, ids]) => [key, [...ids]])),
  };
}

function keptProficiencies(stored: Proficiencies, before: Build, after: Build, { library, items }: ChangeContext): Proficiencies {
  const was = resolveBuild(before, library, items);
  const now = resolveBuild(after, library, items);
  return hasMissingContent(now.warnings)
    ? stored
    : withoutLostGrants(stored, listGrants(before, was.sources, library), listGrants(after, now.sources, library));
}

// A build change that drops levels or classes ends the undo of the last level-up (3.2).
function removesLevels(before: Build | null, after: Build): boolean {
  return (
    before !== null &&
    before.classes.some((buildClass) => {
      const kept = after.classes.find((candidate) => sameRef(candidate.class, buildClass.class));
      return kept === undefined || kept.levels.length < buildClass.levels.length;
    })
  );
}

function withLevel(build: Build, levelUp: LevelUp): Build {
  const characterLevel = buildLevelCount(build) + 1;
  const level = { characterLevel, hitPoints: levelUp.hitPoints, improvement: levelUp.improvement };
  const { added, swapped, cantripSwapped } = levelUp.spellsKnown;
  const known = (current: readonly string[]) => {
    const swaps = [swapped, cantripSwapped].filter((swap): swap is SpellSwap => swap !== null && current.includes(swap.out));
    const out = new Set(swaps.map((swap) => swap.out));
    return [...new Set([...current.filter((slug) => !out.has(slug)), ...added, ...swaps.map((swap) => swap.in)])];
  };
  const existing = build.classes.find((buildClass) => sameRef(buildClass.class, levelUp.class));
  const classes =
    existing === undefined
      ? [
          ...build.classes,
          { class: { ...levelUp.class }, subclass: levelUp.subclass, levels: [level], spellsKnown: known([]) },
        ]
      : build.classes.map((buildClass) =>
          buildClass === existing
            ? {
                ...buildClass,
                subclass: levelUp.subclass ?? buildClass.subclass,
                levels: [...buildClass.levels, level],
                spellsKnown: known(buildClass.spellsKnown),
              }
            : buildClass,
        );
  return { ...build, classes, picks: { ...build.picks, ...levelUp.picks } };
}

// A level-up heals by the hit points gained, as MPMB does; the snapshot makes the undo exact.
function levelUp(character: Character, value: LevelUp, at: number, context: ChangeContext | undefined): Character {
  if (character.build === null) {
    return character;
  }
  const before: CharacterWithoutSnapshot = withoutKey(character, 'lastLevelUp');
  const build = withLevel(character.build, value);
  const levelled = rederived({ ...character, build }, context);
  const gained = Math.max(0, levelled.hitPoints.max - character.hitPoints.max);
  return {
    ...levelled,
    hitPoints: { ...levelled.hitPoints, current: Math.min(levelled.hitPoints.max, levelled.hitPoints.current + gained) },
    lastLevelUp: { before, level: buildLevelCount(build), at },
  };
}
