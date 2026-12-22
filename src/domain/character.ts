import { ABILITIES, type Ability } from '@/rules/abilities';
import { DEFAULT_POINT_BUY_BUDGET, type AbilityMethod } from '@/rules/abilityMethods';
import type { LevelHitPoints } from '@/rules/hitPointsPerLevel';
import { MAX_LEVEL, MIN_LEVEL } from '@/rules/level';
import { SKILL_IDS, type SkillId, type SkillProficiency } from '@/rules/skills';
import type { ToolCheck } from '@/rules/tools';
import { noCoins, type Coin, type Coins } from './coins';
import type { Name } from './name';
import type { LibraryRef } from './pack';
import {
  emptyPlayFields,
  noExtraSlots,
  upgradeSpellV1,
  upgradeSpellV3,
  withSource,
  type HitDie,
  type PlayFields,
  type PlayFieldsV6,
  type PlayState,
  type Resource,
  type ResourceV1,
  type Spell,
  type SpellV1,
  type SpellV2,
  type SpellV3,
} from './play';

export interface ToolProficiency extends ToolCheck {
  name: string;
}

export type ToolProficiencyV1 = Omit<ToolProficiency, 'ability'>;

export const PROFICIENCY_LISTS = ['languages', 'armor', 'weapons'] as const;

export type ProficiencyList = (typeof PROFICIENCY_LISTS)[number];

export interface Proficiencies {
  tools: ToolProficiency[];
  languages: string[];
  armor: string[];
  weapons: string[];
}

export type ProficienciesV1 = Omit<Proficiencies, 'tools'> & { tools: ToolProficiencyV1[] };

export interface CharacterClass {
  name: string;
  level: number;
}

export interface HitPoints {
  current: number;
  max: number;
  temporary: number;
}

export interface CharacterV3 {
  id: string;
  campaignId: string;
  name: string;
  race: string;
  classes: CharacterClass[];
  abilityScores: Record<Ability, number>;
  saveProficiencies: Record<Ability, boolean>;
  skills: Record<SkillId, SkillProficiency>;
  hitPoints: HitPoints;
  armorClass: number;
  speed: number;
  archived: boolean;
  proficiencies: Proficiencies;
  attunementLimit: number;
  coins: Coins;
  createdAt: number;
  updatedAt: number;
}

export interface BuildRace {
  race: LibraryRef;
  subrace: LibraryRef | null;
  // Shown instead of the subrace or race name ("Moon elf").
  label: string | null;
}

export type Improvement =
  | { kind: 'asi'; bonuses: Partial<Record<Ability, 1 | 2>> }
  | { kind: 'feat'; feat: LibraryRef };

export interface BuildLevel {
  // 1–20, unique across the classes: the order the level-ups happened.
  characterLevel: number;
  hitPoints: LevelHitPoints;
  improvement: Improvement | null;
}

export interface BuildClass {
  class: LibraryRef;
  subclass: LibraryRef | null;
  // levels[i] is class level i + 1.
  levels: BuildLevel[];
  // Cantrip and spell slugs picked from the class list, in pick order.
  spellsKnown: string[];
}

// Keys: an ability bonus is `${entryId}#${effectIndex}`, a choice `${entryId}#${chooseId}` (`#${take}` added for a
// repeatable feat's second take and later), a struck proficiency
// `${type}:${id}` ("skill:perception", "weapon:longsword", "armor:medium").
export interface Build {
  race: BuildRace | null;
  background: LibraryRef | null;
  classes: BuildClass[];
  baseScores: Record<Ability, number>;
  abilityMethod: AbilityMethod;
  pointBuyBudget: number;
  abilityBonusTargets: Record<string, Ability>;
  picks: Record<string, string[]>;
  equipmentChoices: Record<string, number>;
  startingGold: number | null;
  removed: string[];
}

export interface Overrides {
  maxHitPoints: number | null;
  armorClass: number | null;
  speed: number | null;
  initiative: number | null;
  abilityScores: Partial<Record<Ability, number>>;
  saveProficiencies: Partial<Record<Ability, boolean>>;
  skills: Partial<Record<SkillId, SkillProficiency>>;
  spellSlots: Partial<Record<number, number>>;
  resources: Record<string, number>;
  spellAttack: Record<string, number>;
  spellDc: Record<string, number>;
}

export const DETAIL_FIELDS = [
  'alignment',
  'personalityTraits',
  'ideals',
  'bonds',
  'flaws',
  'age',
  'height',
  'weight',
  'eyes',
  'skin',
  'hair',
  'deity',
  'backstory',
] as const;

export type DetailField = (typeof DETAIL_FIELDS)[number];

export type Details = Record<DetailField, string>;

export interface SpellSet {
  id: string;
  name: string;
  spellIds: string[];
}

export interface LevelUpSnapshot {
  before: CharacterWithoutSnapshot;
  level: number;
  at: number;
}

export interface BuildFields {
  build: Build | null;
  overrides: Overrides;
  xp: number;
  details: Details;
  spellSets: SpellSet[];
  lastLevelUp: LevelUpSnapshot | null;
}

export type Character = CharacterV3 & PlayFields & BuildFields;

export type CharacterWithoutSnapshot = Omit<Character, 'lastLevelUp'>;

type CharacterV11WithoutSnapshot = Omit<CharacterWithoutSnapshot, 'recentForms'>;

// Before recently used forms: the same record without `recentForms`, its level-up snapshot included.
export type CharacterV11 = CharacterV11WithoutSnapshot & {
  lastLevelUp: (Omit<LevelUpSnapshot, 'before'> & { before: CharacterV11WithoutSnapshot }) | null;
};

type CharacterV10WithoutSnapshot = Omit<CharacterV11WithoutSnapshot, 'formHitPoints'>;

// Before Wild Shape forms: the same record without `formHitPoints`, its level-up snapshot included.
export type CharacterV10 = CharacterV10WithoutSnapshot & {
  lastLevelUp: (Omit<LevelUpSnapshot, 'before'> & { before: CharacterV10WithoutSnapshot }) | null;
};

type CharacterV9WithoutSnapshot = Omit<CharacterV10WithoutSnapshot, 'extraSlots'>;

// Before extra slots: the same record without `extraSlots`, its level-up snapshot included.
export type CharacterV9 = CharacterV9WithoutSnapshot & {
  lastLevelUp: (Omit<LevelUpSnapshot, 'before'> & { before: CharacterV9WithoutSnapshot }) | null;
};

type CharacterV8WithoutSnapshot = Omit<CharacterV9WithoutSnapshot, 'spells'> & { spells: SpellV3[] };

// Before a spell could count for a chosen class: spells without `countsFor`, its level-up snapshot included.
export type CharacterV8 = CharacterV8WithoutSnapshot & {
  lastLevelUp: (Omit<LevelUpSnapshot, 'before'> & { before: CharacterV8WithoutSnapshot }) | null;
};

// Before state picks: the same record without `statePicks`, its level-up snapshot included.
export type CharacterV7 = Omit<CharacterV8, 'statePicks' | 'lastLevelUp'> & {
  lastLevelUp: (Omit<LevelUpSnapshot, 'before'> & { before: Omit<CharacterV8WithoutSnapshot, 'statePicks'> }) | null;
};

// Before states: the same record without `states`, its level-up snapshot included.
export type CharacterV6 = Omit<CharacterV7, 'states' | 'lastLevelUp'> & {
  lastLevelUp: (Omit<LevelUpSnapshot, 'before'> & { before: Omit<CharacterV8WithoutSnapshot, 'states' | 'statePicks'> }) | null;
};

export type PlayFieldsV5 = Omit<PlayFieldsV6, 'spells' | 'resources'> & { spells: SpellV2[]; resources: ResourceV1[] };

export type CharacterV5 = CharacterV3 & PlayFieldsV5;

export type CharacterV4 = Omit<CharacterV5, 'spells'> & { spells: SpellV1[] };

export type CharacterV2 = Omit<CharacterV3,'attunementLimit' | 'coins' | 'proficiencies'> & {
  proficiencies: ProficienciesV1;
};

export type CharacterV1 = Omit<CharacterV2, 'archived' | 'proficiencies'>;

export interface Range {
  readonly min: number;
  readonly max: number;
}

export const CHARACTER_LIMITS = {
  raceMaxLength: 100,
  classNameMaxLength: 100,
  classLevel: { min: MIN_LEVEL, max: MAX_LEVEL },
  totalLevelMax: MAX_LEVEL,
  abilityScore: { min: 1, max: 30 },
  hitPoints: {
    current: { min: 0, max: 999 },
    max: { min: 1, max: 999 },
    temporary: { min: 0, max: 999 },
  },
  armorClass: { min: 0, max: 99 },
  speed: { min: 0, max: 999 },
  proficiencyEntryMaxLength: 100,
  proficiencyEntriesMax: 50,
  attunementLimit: { min: 0, max: 20 },
  xp: { min: 0, max: 999_999 },
  initiative: { min: -20, max: 40 },
  detailMaxLength: 500,
  backstoryMaxLength: 4_000,
  spellSetsMax: 20,
  spellSetNameMaxLength: 100,
  spellSetIdsMax: 100,
} as const satisfies {
  raceMaxLength: number;
  classNameMaxLength: number;
  classLevel: Range;
  totalLevelMax: number;
  abilityScore: Range;
  hitPoints: Record<keyof HitPoints, Range>;
  armorClass: Range;
  speed: Range;
  proficiencyEntryMaxLength: number;
  proficiencyEntriesMax: number;
  attunementLimit: Range;
  xp: Range;
  initiative: Range;
  detailMaxLength: number;
  backstoryMaxLength: number;
  spellSetsMax: number;
  spellSetNameMaxLength: number;
  spellSetIdsMax: number;
};

export const BUILD_LIMITS = {
  keyMaxLength: 200,
  keysMax: 200,
  picksPerChoiceMax: 60,
  spellsKnownMax: 100,
  removedMax: 100,
  startingGold: { min: 0, max: 999_999 },
  rolledHitPoints: { min: 1, max: 12 },
} as const satisfies {
  keyMaxLength: number;
  keysMax: number;
  picksPerChoiceMax: number;
  spellsKnownMax: number;
  removedMax: number;
  startingGold: Range;
  rolledHitPoints: Range;
};

export const DEFAULT_ATTUNEMENT_LIMIT = 3;

export function emptyOverrides(): Overrides {
  return {
    maxHitPoints: null,
    armorClass: null,
    speed: null,
    initiative: null,
    abilityScores: {},
    saveProficiencies: {},
    skills: {},
    spellSlots: {},
    resources: {},
    spellAttack: {},
    spellDc: {},
  };
}

export function emptyDetails(): Details {
  return recordOf(DETAIL_FIELDS, '');
}

export function emptyBuildFields(): BuildFields {
  return { build: null, overrides: emptyOverrides(), xp: 0, details: emptyDetails(), spellSets: [], lastLevelUp: null };
}

export function newBuild(baseScores: Record<Ability, number>): Build {
  return {
    race: null,
    background: null,
    classes: [],
    baseScores: { ...baseScores },
    abilityMethod: 'manual',
    pointBuyBudget: DEFAULT_POINT_BUY_BUDGET,
    abilityBonusTargets: {},
    picks: {},
    equipmentChoices: {},
    startingGold: null,
    removed: [],
  };
}

export function buildLevelCount(build: Pick<Build, 'classes'>): number {
  return build.classes.reduce((sum, buildClass) => sum + buildClass.levels.length, 0);
}

export function sameRef(a: LibraryRef, b: LibraryRef): boolean {
  return a.packId === b.packId && a.entryId === b.entryId;
}

export function isWholeInRange(value: number, { min, max }: Range): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

export type ProficiencyChange =
  | { field: 'tools'; value: readonly ToolProficiency[] }
  | { field: 'proficiencyList'; list: ProficiencyList; value: readonly string[] };

export type OverrideChange =
  | { key: 'maxHitPoints' | 'armorClass' | 'speed' | 'initiative'; value: number | null }
  | { key: 'abilityScore'; ability: Ability; value: number | null }
  | { key: 'saveProficiency'; ability: Ability; value: boolean | null }
  | { key: 'skill'; skill: SkillId; value: SkillProficiency | null }
  | { key: 'spellSlot'; level: number; value: number | null }
  | { key: 'resource' | 'spellAttack' | 'spellDc'; source: string; value: number | null };

// One level-up as the dialog submits it: `picks` are merged into the build, `spellsKnown` changes the class list.
export interface LevelUp {
  class: LibraryRef;
  subclass: LibraryRef | null;
  hitPoints: LevelHitPoints;
  improvement: Improvement | null;
  picks: Record<string, string[]>;
  // `swapped` replaces a spell of 1st level or higher, `cantripSwapped` a cantrip.
  spellsKnown: { added: string[]; swapped: SpellSwap | null; cantripSwapped: SpellSwap | null };
}

export interface SpellSwap {
  out: string;
  in: string;
}

export type ManualToggle =
  | { to: 'manual' }
  | {
      to: 'automated';
      race: BuildRace | null;
      background: LibraryRef | null;
      classes: readonly { class: LibraryRef; subclass: LibraryRef | null; spellsKnown: readonly string[] }[];
      picks: Readonly<Record<string, readonly string[]>>;
    };

export type CharacterChange =
  | { field: 'name'; value: Name }
  | { field: 'race'; value: string }
  | { field: 'classes'; value: readonly CharacterClass[] }
  | { field: 'abilityScore'; ability: Ability; value: number }
  | { field: 'saveProficiency'; ability: Ability; value: boolean }
  | { field: 'skill'; skill: SkillId; value: SkillProficiency }
  | { field: 'hitPoints'; part: keyof HitPoints; value: number }
  | { field: 'armorClass'; value: number }
  | { field: 'speed'; value: number }
  | { field: 'attunementLimit'; value: number }
  | { field: 'coins'; coin: Coin; value: number }
  | ProficiencyChange
  | PlayBuildChange
  | { field: 'play'; value: PlayState }
  | { field: 'spellPrepared'; spellId: string; value: boolean }
  // Prepares a spell from a class's whole list: `spell` is its row with the id `listSpellId(slug)` (listSpells.ts).
  | { field: 'prepareListSpell'; spell: Spell }
  | BuildChange
  | { field: 'xp'; value: number }
  | { field: 'spellSets'; value: readonly SpellSet[] }
  | { field: 'prepareSet'; setId: string }
  | { field: 'levelUp'; value: LevelUp; at: number }
  | { field: 'undoLevelUp' };

export type BuildChange =
  | { field: 'build'; value: Build }
  | { field: 'override'; value: OverrideChange }
  | { field: 'details'; value: Details }
  | { field: 'manualToggle'; value: ManualToggle };

export type PlayBuildChange =
  | { field: 'spells'; value: readonly Spell[] }
  | { field: 'spellSlotMax'; level: number; value: number }
  | { field: 'pactSlots'; count: number; level: number }
  | { field: 'resources'; value: readonly Resource[] }
  | { field: 'hitDiceMax'; die: HitDie; value: number };

export function emptyProficiencies(): Proficiencies {
  return { tools: [], languages: [], armor: [], weapons: [] };
}

export function upgradeCharacterV1(row: CharacterV1): CharacterV2 {
  return { ...row, archived: false, proficiencies: emptyProficiencies() };
}

export function lacksToolAbility(proficiencies: ProficienciesV1): boolean {
  return proficiencies.tools.some((tool) => !('ability' in tool));
}

export function upgradeProficienciesV1(proficiencies: ProficienciesV1): Proficiencies {
  const tools: readonly (ToolProficiencyV1 & Partial<Pick<ToolProficiency, 'ability'>>)[] = proficiencies.tools;
  return { ...proficiencies, tools: tools.map((tool) => ({ ...tool, ability: tool.ability ?? null })) };
}

export function upgradeCharacterV2(row: CharacterV2): CharacterV3 {
  return {
    ...row,
    proficiencies: upgradeProficienciesV1(row.proficiencies),
    attunementLimit: DEFAULT_ATTUNEMENT_LIMIT,
    coins: noCoins(),
  };
}

export function lacksPlayFields(row: object): boolean {
  return Object.keys(emptyPlayFields()).some((key) => !(key in row));
}

export function upgradeCharacterV3(row: CharacterV3 & Partial<PlayFieldsV5>): CharacterV5 {
  return { ...emptyPlayFields(), ...row };
}

export function lacksSpellRefs(row: Pick<CharacterV4, 'spells'>): boolean {
  return row.spells.some((spell) => !('libraryRef' in spell));
}

export function upgradeCharacterV4(row: CharacterV4): CharacterV5 {
  return { ...row, spells: row.spells.map(upgradeSpellV1) };
}

export function lacksBuildFields(row: object): boolean {
  return Object.keys(emptyBuildFields()).some((key) => !(key in row));
}

// Existing characters become manual: every number stays as entered.
export function upgradeCharacterV5(row: CharacterV5 & Partial<BuildFields>): Character {
  return {
    ...emptyBuildFields(),
    ...row,
    spells: row.spells.map((spell) => ({ ...withSource(spell), countsFor: null })),
    resources: row.resources.map(withSource),
    states: [],
    statePicks: {},
    extraSlots: noExtraSlots(),
    formHitPoints: null,
    recentForms: [],
  };
}

export function lacksStates(row: object): boolean {
  return !('states' in row);
}

// A character stored before states is in none, and neither was its level-up snapshot.
export function upgradeCharacterV6(row: CharacterV6 & Partial<Pick<Character, 'states'>>): CharacterV7 {
  const { lastLevelUp } = row;
  return {
    ...row,
    states: row.states ?? [],
    lastLevelUp: lastLevelUp === null ? null : { ...lastLevelUp, before: { states: [], ...lastLevelUp.before } },
  };
}

export function lacksStatePicks(row: object): boolean {
  return !('statePicks' in row);
}

// A character stored before state picks has none, and neither had its level-up snapshot.
export function upgradeCharacterV7(row: CharacterV7 & Partial<Pick<Character, 'statePicks'>>): CharacterV8 {
  const { lastLevelUp } = row;
  return {
    ...row,
    statePicks: row.statePicks ?? {},
    lastLevelUp: lastLevelUp === null ? null : { ...lastLevelUp, before: { statePicks: {}, ...lastLevelUp.before } },
  };
}

function lacksSpellCountsFor(spells: readonly object[]): boolean {
  return spells.some((spell) => !('countsFor' in spell));
}

export function lacksCountsFor(row: Pick<CharacterV8, 'spells' | 'lastLevelUp'>): boolean {
  return lacksSpellCountsFor(row.spells) || (row.lastLevelUp !== null && lacksSpellCountsFor(row.lastLevelUp.before.spells));
}

// A spell stored before it could count for a chosen class leaves that to the rules, in the level-up snapshot too.
export function upgradeCharacterV8(row: CharacterV8): CharacterV9 {
  const { lastLevelUp } = row;
  return {
    ...row,
    spells: row.spells.map(upgradeSpellV3),
    lastLevelUp:
      lastLevelUp === null
        ? null
        : { ...lastLevelUp, before: { ...lastLevelUp.before, spells: lastLevelUp.before.spells.map(upgradeSpellV3) } },
  };
}

export function lacksExtraSlots(row: object): boolean {
  return !('extraSlots' in row);
}

// A character stored before extra slots has none, and neither had its level-up snapshot.
export function upgradeCharacterV9(row: CharacterV9 & Partial<Pick<Character, 'extraSlots'>>): CharacterV10 {
  const { lastLevelUp } = row;
  return {
    ...row,
    extraSlots: row.extraSlots ?? noExtraSlots(),
    lastLevelUp: lastLevelUp === null ? null : { ...lastLevelUp, before: { extraSlots: noExtraSlots(), ...lastLevelUp.before } },
  };
}

export function lacksFormHitPoints(row: object): boolean {
  return !('formHitPoints' in row);
}

// A character stored before Wild Shape forms is in none, and neither was its level-up snapshot.
export function upgradeCharacterV10(row: CharacterV10 & Partial<Pick<Character, 'formHitPoints'>>): CharacterV11 {
  const { lastLevelUp } = row;
  return {
    ...row,
    formHitPoints: row.formHitPoints ?? null,
    lastLevelUp: lastLevelUp === null ? null : { ...lastLevelUp, before: { formHitPoints: null, ...lastLevelUp.before } },
  };
}

export function lacksRecentForms(row: object): boolean {
  return !('recentForms' in row);
}

// A character stored before recently used forms has none, and neither had its level-up snapshot.
export function upgradeCharacterV11(row: CharacterV11 & Partial<Pick<Character, 'recentForms'>>): Character {
  const { lastLevelUp } = row;
  return {
    ...row,
    recentForms: row.recentForms ?? [],
    lastLevelUp: lastLevelUp === null ? null : { ...lastLevelUp, before: { recentForms: [], ...lastLevelUp.before } },
  };
}

export function newCharacter({
  id,
  campaignId,
  name,
  now,
}: {
  id: string;
  campaignId: string;
  name: Name;
  now: number;
}): Character {
  return {
    id,
    campaignId,
    name,
    race: '',
    classes: [{ name: '', level: 1 }],
    abilityScores: recordOf(ABILITIES, 10),
    saveProficiencies: recordOf(ABILITIES, false),
    skills: recordOf(SKILL_IDS, 'none'),
    hitPoints: { current: 1, max: 1, temporary: 0 },
    armorClass: 10,
    speed: 30,
    archived: false,
    proficiencies: emptyProficiencies(),
    attunementLimit: DEFAULT_ATTUNEMENT_LIMIT,
    coins: noCoins(),
    ...emptyPlayFields(),
    ...emptyBuildFields(),
    createdAt: now,
    updatedAt: now,
  };
}

export function recordOf<K extends string, V>(keys: readonly K[], value: V): Record<K, V> {
  return Object.fromEntries(keys.map((key) => [key, value])) as Record<K, V>;
}

// A level-up stamps the character with its own time, the time its snapshot keeps, so its undo can tell whether
// anything changed since.
export function changedAt(change: CharacterChange, now: number): number {
  return change.field === 'levelUp' ? change.at : now;
}
