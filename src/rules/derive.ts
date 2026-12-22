import { sameRef, type Build, type Character, type Overrides } from '@/domain/character';
import type { CompanionRole, CreatureFilter, CreatureSize } from '@/domain/creature';
import {
  actionCosts,
  isSize,
  lineName,
  lineNames,
  OTHER_SPEED_MODES,
  stateOf,
  type ActionType,
  type ArmorClass,
  type BONUS_WEAPON_SCOPES,
  type BonusTarget,
  type ChoiceSpec,
  type Effect,
  type FeatureChoiceFrom,
  type FreeCasts,
  type OtherSpeedMode,
  type Regain,
  type Requirement,
  type Size,
  type SpeedMode,
  type Spellcasting,
  type SpellSchools,
  type StateEnd,
  type StatePick,
  type Value,
  type ValueContext,
} from '@/domain/effects';
import type { Item } from '@/domain/inventory';
import { slugOf, slugOfId, type Library } from '@/domain/library';
import { spellFromEntry } from '@/domain/libraryCopy';
import { listSpellId } from '@/domain/listSpells';
import { CUSTOM_ORIGIN_RULE_ID, ENTRY_TYPES, libraryRefOf, packIdOf, type EntryType, type LibraryEntry, type LibraryEntryOf, type LibraryRef, type TextBlock } from '@/domain/pack';
import { HIT_DICE, SPELL_LEVELS, type HitDie, type Recovery, type Spell } from '@/domain/play';
import { ABILITIES, abilityModifier, savingThrowBonus, type Ability } from './abilities';
import { isAdvantageEffect, markerOf, withoutRepeatedMarkers, type AdvantageMarker, type DerivedAdvantage } from './advantages';
import { armorClass, HEAVY_ARMOR_SLOWDOWN, tooHeavy, type AcBonus, type AcFormula, type ArmorClassResult, type EquippedArmor } from './armorClass';
import {
  attacks,
  naturalDice,
  spellAttackBonus,
  spellSaveDc,
  type Attack,
  type AttackBonus,
  type EquippedWeapon,
  type FeatureNote,
} from './attacks';
import { castingActionType } from './castingTime';
import { classLabel, classLine } from './classLabel';
import type { AppliedCreatureRule } from './companionSheet';
import {
  alsoFrom,
  listGrants,
  listKeys,
  picksOf,
  proficiencyGrants,
  saveGrants,
  skillGrants,
  sourcedLists,
  TOOL_PICK_PREFIX,
  type ListGrants,
  type SourcedLists,
} from './deriveProficiencies';
import {
  activeEffects,
  choiceKey,
  featureKey,
  hasMissingContent,
  listedFeatures,
  matchKey,
  resolveBuild,
  resourceOwner,
  type EffectSource,
  type LapsedPicks,
  type ResolvedClass,
  type SheetSource,
  type StruckFeature,
  type Warning,
} from './deriveSources';
import { hitPointParts, maxHitPoints, type HitPointLevel, type HitPointPart } from './hitPointsPerLevel';
import { lapsedSpellGrants } from './lapsedRows';
import { sheetLineNotes, type NotedEntry } from './lineNotes';
import { MAX_LEVEL, MIN_LEVEL, proficiencyBonus } from './level';
import { assignPrepared, preparedCount, preparingLines, type PreparedCandidate, type PreparingLine } from './preparedCount';
import type { LineRegain } from './regain';
import { requirementMet, unmetRequirement, type RequirementContext } from './requirements';
import { SKILL_ABILITY, SKILL_IDS, passivePerception, skillBonus, type SkillId, type SkillProficiency } from './skills';
import { spellDamageBonusApplies } from './spellDamage';
import { baseCastLevel, isEmptyLine, slotGrowth, spellLineAt, takesHigherSlots, type CastBy, type SpellLine, type SpellLineAt, type SpellLineContext } from './spellLine';
import { listAdditions, onSpellList, spellListOf, type SpellList } from './spellList';
import { bookFree } from './spellbook';
import { classMaxSpellLevel, pactSlots, spellSlots } from './spellSlots';
import { heldEnd } from './states';
import { swapRules, type SwapRule } from './swaps';
import { evaluate } from './value';
import { failingWhen, whenHolds, type NeededWhen, type WhenState } from './when';

export type { SourcedEntry, SourcedTool } from './deriveProficiencies';
export { hasMissingContent } from './deriveSources';
export type { SheetSource, Warning } from './deriveSources';

export type AutomatedCharacter = Character & { build: Build };

export interface AbilityPart {
  source: SheetSource;
  bonus: number;
  key: string;
  movable: boolean;
}

export interface AbilityMinimum {
  value: number;
  source: SheetSource;
}

export interface AbilityBreakdown {
  base: number;
  parts: AbilityPart[];
  cap: number | null;
  minimum: AbilityMinimum | null;
  edited: boolean;
}

export interface SpellcastingSource {
  key: string;
  name: string;
  ability: Ability;
  attack: number;
  dc: number;
  edited: { attack: boolean; dc: boolean };
  list: SpellList | null;
  // The highest level a class that prepares from its whole list prepares at; null for every other line.
  listUpTo: number | null;
  cantripsKnown: { have: number; max: number } | null;
  spellsKnown: { have: number; max: number } | null;
  // have: the spells of 1st level and up in the book; free: those the levels gave; granted: those features added. The
  // rest were copied in.
  book: { have: number; free: number; granted: number; maxLevel: number } | null;
  schools: SpellSchools | null;
  prepared: { have: number; max: number } | null;
}

// A spell of 1st level and up that a class can prepare from its whole list, once per slug (the first pack's entry);
// `classes` are the keys of the lines whose list has it at their level, in build order.
export interface ListSpell {
  slug: string;
  name: string;
  level: number;
  concentration: boolean;
  ritual: boolean;
  libraryRef: LibraryRef;
  classes: string[];
}

export interface FreeCast {
  resource: string;
  source: SheetSource;
  // The class of a class or subclass feature, whose spellcasting line the cast falls back on.
  classId: string | null;
  ability: Ability | null;
  // The level it casts the spell at, null for the spell's own.
  castLevel: number | null;
}

export interface DerivedSpell {
  id: string;
  source: string;
  from: SheetSource;
  slug: string;
  name: string;
  level: number;
  concentration: boolean;
  ritual: boolean;
  libraryRef: LibraryRef;
  alwaysPrepared: boolean;
  // false while only a grant from outside a class makes it always prepared.
  alwaysPreparedByClass: boolean;
  // The class whose spellbook holds the spell.
  book: string | null;
  // null: the class's ability while the character has no spellcasting class.
  ability: Ability | null;
  freeCasts: FreeCast[];
  // The level its grant casts it at, at will and without a slot (Fiendish Vigor), null otherwise.
  castLevel: number | null;
}

export interface PoolFeed {
  source: SheetSource;
  max: number;
  notes: FeatureNote[];
}

export interface DerivedResource {
  id: string;
  name: string;
  max: number;
  edited: boolean;
  pool: boolean;
  recovery: Recovery;
  source: SheetSource;
  fedBy: PoolFeed[];
}

export interface OpenChoice {
  key: string;
  source: SheetSource;
  // The class whose entry, subclass or features make the choice.
  classId: string | null;
  spec: ChoiceSpec;
  count: number;
  picked: string[];
  // Picks another entry or choice also gives: they count as open until swapped.
  wasted: string[];
  // Held picks whose requirement no longer holds. They stop working until it holds again (PHB p. 165, Feats).
  invalid: InvalidPick[];
  options: string[] | null;
  // The cantrips or spells known a casting class's level gives that its known spells don't hold yet: the picks are the
  // class's known spells of that kind, kept in its `spellsKnown`. Raised only while open, and never in `allChoices`.
  classSpells: 'cantrips' | 'spells' | null;
}

// The parts of a requirement that fail. `levelIn` is the class slug whose level `needs.level` counts, null for the
// character level. `noClassLevel`: the requirement needs a level in `levelIn`, which the character lacks.
export interface Unmet {
  needs: Requirement;
  levelIn: string | null;
  noClassLevel: boolean;
}

export interface InvalidPick extends Unmet {
  pick: string;
}

export interface DerivedFeature {
  id: string;
  name: string;
  source: SheetSource;
  level: number | null;
  text: TextBlock[];
  notes: FeatureNote[];
  choices: OpenChoice[];
  // The `build.removed` key that strikes it, for a feature an optional rule adds.
  removeKey: string | null;
  // A feat taken at an improvement level whose requirement no longer holds.
  unmet: Unmet | null;
  // A pick whose requirement fails, or what such a pick grants: none of its effects apply.
  lapsed: boolean;
}

export interface RemovedFeature {
  key: string;
  name: string;
  source: SheetSource;
  level: number | null;
}

export interface LineHeal {
  dice: string;
  flat: number;
  perSlotLevel: boolean;
}

export interface LineBringsUp {
  key: string | null;
  reference: string;
}

export interface ActionLine {
  type: 'action' | 'bonus' | 'reaction' | 'free';
  name: string;
  source: SheetSource;
  // What one use spends: every resource it names that has a limit, or nothing when one of them isn't held.
  costs: { resource: string; amount: number }[];
  // Every resource it uses has no limit at this level (Rage at 20th).
  unlimited: boolean;
  // A resource with a limit it uses, or one its regain gives back or pays with, isn't held, so it can't be used.
  unheld: boolean;
  // The key of the state one use starts.
  starts: string | null;
  // The companion one use brings up: the key of its grant, as `companionGrants` keys it, null when the library has no
  // entry holding what the `<slug>#<id>` reference names.
  bringsUp: LineBringsUp | null;
  // The lowest level of the spell slot one use spends.
  slot: number | null;
  // The hit points one use gives the holder: `dice` plus `flat`, the dice count times the spent slot's level with
  // `perSlotLevel`.
  heal: LineHeal | null;
  // The creatures the form it starts can be from this line, in place of its state's pick (Elemental Wild Shape).
  creatures: CreatureFilter | null;
  // What one use gives back. One with `afterShortRest` is offered when a short rest ends, one with `onInitiative` given
  // by an initiative roll, neither used on its own.
  regain: LineRegain | null;
  // The line's `when` that fails now, so it can't be used.
  needs: NeededWhen | null;
  // The name of the state the line is off in while that state holds, so it can't be used.
  offIn: string | null;
  castingAbility: Ability | null;
  // A free cast's spell line at its cast level, with its source's numbers, bonuses and edits; null when the spell has
  // none.
  spellLine: SpellLineAt | null;
  notes: FeatureNote[];
}

// What a state gives while it is active, with the values at this level.
export type StateBenefit =
  | {
      kind: 'bonus';
      to: BonusTarget;
      value: number;
      weapon: (typeof BONUS_WEAPON_SCOPES)[number] | null;
      skill: SkillId | null;
      ability: Ability | null;
    }
  | { kind: 'speed'; mode: SpeedMode; set: number | null; bonus: number }
  | { kind: 'sense'; sense: string; range: number }
  | { kind: 'resistance'; damage: string }
  | { kind: 'immunity'; to: string }
  | { kind: 'action'; type: ActionType; name: string }
  | { kind: 'naturalWeapon'; name: string; dice: string; type: string }
  | { kind: 'note'; label: string; value: string }
  | AdvantageMarker;

// An option of a state's pick: `name` without the declaring feature's ("Archer" for "Starry Form: Archer").
export interface StateOption {
  slug: string;
  name: string;
  gives: StateBenefit[];
}

// Why a state can't hold now: a `when` it needs fails, or one of its ends holds.
export type StateStop = { kind: 'needs'; when: NeededWhen } | { kind: 'ended'; by: StateEnd };

// A state an entry declares: `id` is its key (`${entryId}#${stateId}`), `active` whether the character is in it and,
// for a state `within` another, that one too. `pick.picked` is the option held while it is active, `pick.change`
// whether it may change while active, at this level. `lasts` is the book's duration as text; `stop` why it can't hold
// now, whatever the character's held states say; `unlessMadeFor` whether body armour can be made for it. `form`: a
// state whose pick is a creature, with the pick's own filter, the declaring entry's level and the creature held.
export interface DerivedState {
  id: string;
  name: string;
  source: SheetSource;
  active: boolean;
  lasts: string | null;
  stop: StateStop | null;
  unlessMadeFor: boolean;
  within: string | null;
  gives: StateBenefit[];
  pick: { options: StateOption[]; picked: string | null; change: boolean } | null;
  form: { creatures: CreatureFilter; level: number; picked: string | null } | null;
}

export interface UnlimitedResource {
  id: string;
  name: string;
  source: SheetSource;
}

export interface BonusPart {
  source: SheetSource;
  value: number;
}

export interface RemovedProficiency {
  key: string;
  name: string;
  source: SheetSource;
  list: keyof SourcedLists;
}

// A companion effect the character holds, keyed as a state is (`<entry id>#<id>`, `item:<item id>#<id>` on an item).
// `state`: the state it holds in, when bound to one.
export interface DerivedCompanionGrant {
  key: string;
  name: string;
  role: CompanionRole;
  creatures: CreatureFilter;
  source: SheetSource;
  level: number;
  classId: string | null;
  state: { key: string; name: string; active: boolean } | null;
}

// A creature rule that holds now, `on` the key of the companion grant, spell summons or form it changes.
export interface DerivedCreatureRule {
  on: string;
  rule: AppliedCreatureRule;
  source: SheetSource;
}

export interface CriticalDice {
  count: number;
  source: SheetSource;
}

export interface Sheet {
  abilityScores: Record<Ability, number>;
  abilityBreakdown: Record<Ability, AbilityBreakdown>;
  proficiencyBonus: number;
  level: number;
  classes: { name: string; subclass: string | null; level: number; label: string }[];
  // Per build class in build order, null for a class the library lacks.
  classLabels: (string | null)[];
  classLine: string;
  raceLabel: string;
  saves: Record<Ability, { proficient: boolean; bonus: number; bonuses: BonusPart[]; source: SheetSource | null; edited: boolean }>;
  // The bonuses to every save, which a death save takes too.
  deathSave: { bonus: number; bonuses: BonusPart[] };
  // Ability checks without a skill, with the skill bonuses that name none.
  checks: Record<Ability, { bonus: number; bonuses: BonusPart[] }>;
  // `halfProficiency`: an unproficient skill that adds half the proficiency bonus (Jack of All Trades).
  skills: Record<
    SkillId,
    { level: SkillProficiency; halfProficiency: boolean; bonus: number; bonuses: BonusPart[]; source: SheetSource | null; edited: boolean }
  >;
  proficiencies: SourcedLists;
  maxHitPoints: { value: number; edited: boolean; parts: HitPointPart[]; bonuses: BonusPart[] };
  hitDice: Record<HitDie, number>;
  // The feat that gives each Hit Die rolled to regain hit points a minimum (Durable).
  hitDieMinimumFrom: SheetSource | null;
  armorClass: ArmorClassResult;
  // The walking speed a source sets (without one, the default 30 ft) and the bonuses that hold now.
  speed: { value: number; edited: boolean; base: { source: SheetSource | null; value: number }; bonuses: BonusPart[] };
  // Flying, swimming, climbing and burrowing speeds the character has.
  speeds: { mode: OtherSpeedMode; value: number; source: SheetSource }[];
  initiative: { value: number; edited: boolean; dexterity: number; bonuses: BonusPart[] };
  senses: { sense: string; range: number; source: SheetSource }[];
  // The deepest subrace's size that sets one, else the race's, else the one picked; a form's creature's in a form.
  size: { value: CreatureSize; source: SheetSource } | null;
  // The slugs of the race and its subraces.
  races: string[];
  passivePerception: { value: number; perception: number; bonuses: BonusPart[] };
  resistances: { damage: string; source: SheetSource }[];
  // Each damage type or condition once, from the first source that gives it.
  immunities: { to: string; source: SheetSource }[];
  // Each advantage or disadvantage once per roll and condition, from the first source that gives it. Never in a number.
  advantages: DerivedAdvantage[];
  spellSlots: number[];
  pactSlots: { count: number; level: number };
  spellcasting: SpellcastingSource[];
  // Each class's list by class slug, with what its features add to the list itself (Tasha's Additional X Spells).
  classLists: Record<string, SpellList>;
  spells: DerivedSpell[];
  // Every spell the lines with a `listUpTo` can prepare, held or not.
  listSpells: ListSpell[];
  // The class line each prepared spell counts for, by spell id.
  preparedFor: ReadonlyMap<string, string>;
  // The class lines each prepared spell could count for, by spell id.
  preparedClasses: ReadonlyMap<string, readonly string[]>;
  resources: DerivedResource[];
  unlimitedResources: UnlimitedResource[];
  features: DerivedFeature[];
  attacks: Attack[];
  // Weapon attacks score a critical hit on a d20 of this or higher: 20, or lower with Improved Critical.
  criticalRange: number;
  // The weapon damage dice each source adds to a critical hit with a melee weapon attack (Brutal Critical).
  criticalDice: CriticalDice[];
  // The numbers each held spell's line is read with, and each `listSpells` row's under its list id, by spell id.
  spellLineContexts: ReadonlyMap<string, SpellLineContext>;
  // Known cantrips and prepared or always prepared spells, with their lines, by level and name.
  spellLines: SpellLine[];
  attacksPerAction: number;
  actions: ActionLine[];
  states: DerivedState[];
  companionGrants: DerivedCompanionGrant[];
  // Rules on form keys included, for the Wild Shape form to read.
  creatureRules: DerivedCreatureRule[];
  // The open choices, a class's cantrips and spells known still to pick among them.
  choices: OpenChoice[];
  // Every choice the entries make, open or not, for screens that change picks.
  allChoices: OpenChoice[];
  // The held picks a level-up, or the sheet at any time, may replace.
  swaps: SwapRule[];
  removedProficiencies: RemovedProficiency[];
  removedFeatures: RemovedFeature[];
  // The ids of the stored resources, spells and states that lapsed picks would give: kept, but not shown or used.
  lapsedRows: LapsedRows;
  // What lapsed picks would grant to the tools, languages, armour and weapons lists.
  lapsedGrants: ListGrants;
  // The lapsed entry that would give each spell the sheet leaves out, by slug.
  lapsedSpellGrants: ReadonlyMap<string, SheetSource>;
  warnings: Warning[];
}

export interface LapsedRows {
  resources: ReadonlySet<string>;
  spells: ReadonlySet<string>;
  states: ReadonlySet<string>;
}

const DEFAULT_SPEED = 30;
const CRITICAL_NATURAL = 20;
const OWNER_ROWS: readonly string[] = ['race', 'subrace', 'background'];
export const SCORE_CAP = 20;

type Modifiers = Record<Ability, number>;
type BonusEffect = Extract<Effect, { kind: 'bonus' }>;

interface Active {
  source: EffectSource;
  effect: Effect;
  index: number;
}

function activeIn(sources: readonly EffectSource[]): Active[] {
  return sources.flatMap((source) => activeEffects(source).map(({ effect, index }) => ({ source, effect, index })));
}

function isAbility(value: string): value is Ability {
  return ABILITIES.some((ability) => ability === value);
}

function perAbility<T>(value: (ability: Ability) => T): Record<Ability, T> {
  return Object.fromEntries(ABILITIES.map((ability) => [ability, value(ability)])) as Record<Ability, T>;
}

function perSkill<T>(value: (skill: SkillId) => T): Record<SkillId, T> {
  return Object.fromEntries(SKILL_IDS.map((skill) => [skill, value(skill)])) as Record<SkillId, T>;
}

function isRacial(source: EffectSource): boolean {
  return source.entry.type === 'race' || source.entry.type === 'subrace';
}

interface RacialScores {
  moves: boolean;
  freed: ReadonlySet<Ability>;
  taken: ReadonlySet<Ability>;
}

// Tasha's Cauldron p. 8, Customizing Your Origin: any racial increase can go on any score, but two can't share one. A
// moved increase takes the score it went to and frees its own for the race's ability picks. Moves count only while the
// campaign has the rule on.
function racialScores(build: Build, all: readonly Active[], moves: boolean): RacialScores {
  const homes: Ability[] = [];
  const landed: Ability[] = [];
  const taken = new Set<Ability>();
  for (const { source, effect, index } of all) {
    if (moves && effect.kind === 'abilityBonus' && isRacial(source)) {
      const target = build.abilityBonusTargets[`${source.entry.id}#${String(index)}`] ?? effect.ability;
      landed.push(target);
      if (target !== effect.ability) {
        homes.push(effect.ability);
        taken.add(target);
      }
    }
  }
  return { moves, freed: new Set(homes.filter((home) => !landed.includes(home))), taken };
}

// The ability score pipeline: base, racial and chosen bonuses (racial ones movable to their target while Tasha's
// Customizing Your Origin is on), level improvements, each bonus capped at its own max (20 unless raised),
// minimums, then the override. The build's bonuses with a raised cap (Primal Champion) come after its other bonuses,
// and item bonuses after the build.
function abilityScores(build: Build, overrides: Overrides, all: readonly Active[], classes: readonly ResolvedClass[], { moves, freed }: RacialScores) {
  const raises = perAbility<{ part: AbilityPart; max: number; item: boolean }[]>(() => []);
  const minimums = perAbility<AbilityMinimum | null>(() => null);
  const add = (ability: Ability, part: AbilityPart, max: number, item: boolean) => {
    raises[ability].push({ part, max, item });
  };
  for (const { source, effect, index } of all) {
    if (effect.kind === 'abilityBonus') {
      const key = `${source.entry.id}#${String(index)}`;
      const movable = moves && isRacial(source);
      const target = movable ? (build.abilityBonusTargets[key] ?? effect.ability) : effect.ability;
      add(target, { source: source.source, bonus: effect.bonus, key, movable }, effect.max ?? SCORE_CAP, source.item !== null);
    } else if (effect.kind === 'choose' && effect.of.type === 'ability') {
      const { of } = effect;
      const key = choiceKey(source.entry.id, effect.id, source.take);
      const picked = picksOf(build, source, effect.id).filter(isAbility);
      for (const ability of of.distinct ? [...new Set(picked)] : picked) {
        if (of.from === 'any' || of.from.includes(ability) || (isRacial(source) && freed.has(ability))) {
          add(ability, { source: source.source, bonus: of.bonus, key, movable: false }, SCORE_CAP, source.item !== null);
        }
      }
    } else if (effect.kind === 'abilityMinimum' && effect.value > (minimums[effect.ability]?.value ?? 0)) {
      minimums[effect.ability] = { value: effect.value, source: source.source };
    }
  }
  for (const cls of classes) {
    cls.build.levels.forEach((buildLevel, index) => {
      if (buildLevel.improvement?.kind !== 'asi') {
        return;
      }
      const source = { id: cls.entry.id, name: cls.entry.entry.name, level: index + 1 };
      for (const ability of ABILITIES) {
        const bonus = buildLevel.improvement.bonuses[ability];
        if (bonus !== undefined) {
          add(ability, { source, bonus, key: `level:${String(buildLevel.characterLevel)}`, movable: false }, SCORE_CAP, false);
        }
      }
    });
  }
  const calculated = perAbility((ability) => {
    const fromBuild = raises[ability].filter((raise) => !raise.item).sort((a, b) => a.max - b.max);
    let score = build.baseScores[ability];
    let cap: number | null = null;
    for (const { part, max } of [...fromBuild, ...raises[ability].filter((raise) => raise.item)]) {
      const limit = Math.max(score, max);
      cap = score + part.bonus > limit ? limit : cap;
      score = Math.min(score + part.bonus, limit);
    }
    cap = cap !== null && score > cap ? null : cap;
    const minimum = minimums[ability] !== null && minimums[ability].value > score ? minimums[ability] : null;
    return { score: minimum?.value ?? score, cap, minimum };
  });
  const scores = perAbility((ability) => overrides.abilityScores[ability] ?? calculated[ability].score);
  const breakdown = perAbility(
    (ability): AbilityBreakdown => ({
      base: build.baseScores[ability],
      parts: raises[ability].map((raise) => raise.part),
      cap: calculated[ability].cap,
      minimum: calculated[ability].minimum,
      edited: overrides.abilityScores[ability] !== undefined,
    }),
  );
  return { scores, breakdown };
}

function contextOf(source: EffectSource, modifiers: Modifiers, bonus: number): ValueContext {
  return { level: source.level, abilityModifiers: modifiers, proficiencyBonus: bonus };
}

interface BonusQuery {
  to: BonusEffect['to'];
  state: WhenState;
  narrow?: (effect: BonusEffect) => boolean;
  // Parts named after the feature, feat or item that gives them, not the class that holds it.
  byEntry?: boolean;
  // A d20 roll adds the proficiency bonus only once (PHB 173), so of the parts worth a share of it only the largest counts.
  roll?: boolean;
}

// The feature, feat or item an effect comes from, since an owner names many features ("Barbarian 7").
function entrySource(source: EffectSource): SheetSource {
  return source.item === null ? { id: source.entry.id, name: source.entry.entry.name, level: null } : source.source;
}

function rollParts(all: readonly Active[], modifiers: Modifiers, bonus: number, { to, state, narrow, byEntry = false, roll = false }: BonusQuery): RollPart[] {
  const parts: RollPart[] = [];
  for (const { source, effect } of all) {
    if (effect.kind !== 'bonus' || effect.to !== to || effect.weapon !== undefined || narrow?.(effect) === false) {
      continue;
    }
    const value = evaluate(effect.value, contextOf(source, modifiers, bonus));
    if (value !== 0 && whenHolds(effect.when ?? 'always', state)) {
      parts.push({
        part: { source: byEntry ? entrySource(source) : source.source, value },
        share: effect.value.kind === 'proficiencyBonus',
        half: isHalfProficiency(effect),
      });
    }
  }
  return roll ? largestShareOnly(parts) : parts;
}

function bonusParts(all: readonly Active[], modifiers: Modifiers, bonus: number, query: BonusQuery): BonusPart[] {
  return rollParts(all, modifiers, bonus, query).map(({ part }) => part);
}

interface RollPart {
  part: BonusPart;
  // Worth a share of the proficiency bonus, whole or divided.
  share: boolean;
  half: boolean;
}

function isHalfProficiency(effect: BonusEffect): boolean {
  return effect.when === 'notProficient' && effect.value.kind === 'proficiencyBonus' && effect.value.divide === 2 && (effect.value.times ?? 1) === 1;
}

function largestShareOnly(parts: readonly RollPart[]): RollPart[] {
  const largest = parts.reduce<RollPart | null>((kept, part) => (part.share && (kept === null || part.part.value > kept.part.value) ? part : kept), null);
  return parts.filter((part) => !part.share || part === largest);
}

const sumOf = (parts: readonly BonusPart[], start = 0) => parts.reduce((sum, part) => sum + part.value, start);

function sumBonus(all: readonly Active[], modifiers: Modifiers, bonus: number, query: BonusQuery): number {
  return sumOf(bonusParts(all, modifiers, bonus, query));
}

// A class or subclass row only while a choice is unsettled: its picks show where they land (class skills).
export function hasOwnerRow(type: EntryType, notes: readonly FeatureNote[], choices: readonly OpenChoice[]): boolean {
  if (type === 'class' || type === 'subclass') {
    return notes.length > 0 || choices.some((choice) => isUnsettled(choice) || choice.invalid.length > 0);
  }
  return OWNER_ROWS.includes(type) && (notes.length > 0 || choices.length > 0);
}

// A class, subclass, race or background card that shows only for its choices.
export function holdsOnlyChoices(feature: DerivedFeature): boolean {
  return feature.level === null && feature.text.length === 0 && feature.notes.length === 0;
}

function isUnsettled(choice: OpenChoice): boolean {
  return choice.picked.length - choice.wasted.length !== choice.count;
}

const CLASS_SPELL_KEYS = { cantrips: 'knownCantrips', spells: 'knownSpells' } as const;

// A class learns its cantrips, and a known caster its spells, as its levels give them; a prepared caster's table has no
// spells known and a book's free spells have their own count. What the class's known spells don't hold yet stays open,
// of the levels the class can learn.
function classSpellsOpen(
  cls: ResolvedClass,
  casting: Spellcasting,
  count: { have: number; max: number } | null,
  kind: 'cantrips' | 'spells',
  spellLevelOf: (slug: string) => number | null,
): OpenChoice[] {
  if (count === null || count.have >= count.max) {
    return [];
  }
  const cantrips = kind === 'cantrips';
  return [
    {
      key: choiceKey(cls.entry.id, CLASS_SPELL_KEYS[kind]),
      source: { id: cls.entry.id, name: cls.entry.entry.name, level: null },
      classId: cls.entry.id,
      spec: {
        type: 'spell',
        from: { list: casting.list, minLevel: cantrips ? 0 : 1, maxLevel: cantrips ? 0 : classMaxSpellLevel(casting, cls.level) },
        prepared: 'known',
        ability: 'spellcasting',
      },
      count: count.max,
      picked: cls.build.spellsKnown.filter((slug) => {
        const spellLevel = spellLevelOf(slug);
        return spellLevel !== null && (spellLevel === 0) === cantrips;
      }),
      wasted: [],
      invalid: [],
      options: null,
      classSpells: kind,
    },
  ];
}

// A per-level table that drops to 0 after the resource existed means its uses stop counting: Rage at 20th and Wild
// Shape through Archdruid (srd-effects).
export function isUnlimitedAt(max: Extract<Effect, { kind: 'resource' }>['max'], level: number): boolean {
  if (max.kind !== 'perLevel') {
    return false;
  }
  const index = Math.min(level, max.values.length) - 1;
  return max.values[index] === 0 && max.values.slice(0, index).some((value) => value > 0);
}

interface UsesTarget {
  key: string;
  name: string;
}

type ResourceEffect = Extract<Effect, { kind: 'resource' }>;

const SHARED_PREFIX = 'shared:';

// A resource's identity: its owner's and its own id, or the key every resource it is shared with has.
function resourceKey(owner: string, resource: Pick<ResourceEffect, 'id' | 'sharedAs'>): string {
  return resource.sharedAs === undefined ? `${owner}#${resource.id}` : `${SHARED_PREFIX}${resource.sharedAs}`;
}

// The resources or states a "<slug>#<id>" can name, most likely first: an entry of the naming effect's own type, then
// a feature, then any type with that id, as packIntegrity accepts them (Dragon Fear, a feat, uses the dragonborn's
// Breath Weapon; a totem option holds in the barbarian's rage).
function referenceTargets(library: Library, type: EntryType, reference: string, kind: 'resource' | 'state'): UsesTarget[] {
  const [slug = '', id = ''] = reference.split('#');
  if (slug === '') {
    return [];
  }
  return referenceCandidates(type).flatMap((candidate) => {
    const entry = library.bySlug(candidate, slug);
    const found = entry?.entry.effects.find(
      (effect): effect is Extract<Effect, { kind: 'resource' | 'state' }> =>
        (effect.kind === 'resource' || effect.kind === 'state') && effect.kind === kind && effect.id === id,
    );
    if (entry === undefined || found === undefined) {
      return [];
    }
    return [{ key: found.kind === 'resource' ? resourceKey(entry.id, found) : `${entry.id}#${id}`, name: found.name }];
  });
}

function referenceCandidates(type: EntryType): EntryType[] {
  return [...new Set<EntryType>([type, 'feature', ...ENTRY_TYPES])];
}

// The name of the entry a "<slug>#<id>" names, most likely first, whether or not it has that id.
function referenceOwnerName(library: Library, type: EntryType, reference: string): string | null {
  const [slug = ''] = reference.split('#');
  if (slug === '') {
    return null;
  }
  for (const candidate of referenceCandidates(type)) {
    const entry = library.bySlug(candidate, slug);
    if (entry !== undefined) {
      return entry.entry.name;
    }
  }
  return null;
}

function usesTargets(library: Library, type: EntryType, uses: string): UsesTarget[] {
  return referenceTargets(library, type, uses, 'resource');
}

// The key of the companion effect, spell summons or form (a state with a creature pick) a "<slug>#<id>" names, looked
// up as referenceTargets looks.
function holderTarget(library: Library, type: EntryType, reference: string): string | null {
  const [slug = '', id = ''] = reference.split('#');
  if (slug === '' || id === '') {
    return null;
  }
  for (const candidate of referenceCandidates(type)) {
    const entry = library.bySlug(candidate, slug);
    if (entry === undefined) {
      continue;
    }
    const holds =
      entry.entry.effects.some((effect) => (effect.kind === 'companion' || (effect.kind === 'state' && effect.pick?.of.type === 'creature')) && effect.id === id) ||
      (entry.type === 'spell' && entry.entry.summons?.id === id);
    if (holds) {
      return `${entry.id}#${id}`;
    }
  }
  return null;
}

// A replaced feature's companion is taken over by a replacing entry holding a companion of the same id, so the rules on
// it reach the replacer's grant (Primal Companion for Ranger's Companion).
function takenOverHolder(key: string, replacedBy: ReadonlyMap<string, readonly EffectSource[]>): string {
  const at = key.lastIndexOf('#');
  const id = key.slice(at + 1);
  const by = replacedBy.get(key.slice(0, at))?.find((source) => source.effects.some((effect) => effect.kind === 'companion' && effect.id === id));
  return by === undefined ? key : `${resourceOwner(by)}#${id}`;
}

function appliedRule(effect: Extract<Effect, { kind: 'creatureRule' }>, valueOf: (value: Value) => number): AppliedCreatureRule {
  switch (effect.rule) {
    case 'proficiencyBonus':
      return { rule: 'proficiencyBonus', to: effect.to };
    case 'minHitPoints':
      return { rule: 'minHitPoints', value: valueOf(effect.value) };
    case 'minScore':
      return { rule: 'minScore', ability: effect.ability, value: effect.value };
    case 'attacksPerAction':
      return { rule: 'attacksPerAction', count: effect.count };
    case 'types':
      return { rule: 'types', types: effect.types };
    case 'widen':
      return { rule: 'widen', creatures: effect.creatures };
    case 'magicalAttacks':
    case 'noAttacks':
    case 'canCast':
    case 'reactionAttack':
      return { rule: effect.rule };
  }
}

interface FedPool {
  target: string;
  name: string;
}

// An entry with one resource of its own whose options spend another entry's resource adds its uses to that pool, and
// is the pool when the character has no other (PHB p. 168, Martial Adept: its die joins superiority dice from another
// source; Tasha's Superior Technique and Metamagic Adept have the same shape). The options it offers decide, not the
// ones picked, so the pool stays the same while the player picks.
function poolFedBy(source: EffectSource, build: Build, library: Library): FedPool | null {
  const own = activeEffects(source).filter(({ effect }) => effect.kind === 'resource');
  if (own.length !== 1) {
    return null;
  }
  const ownKeys = new Set(source.effects.flatMap((effect) => (effect.kind === 'resource' ? [resourceKey(source.entry.id, effect)] : [])));
  const targets = new Map<string, string>();
  for (const { effect } of activeEffects(source)) {
    if (effect.kind !== 'choose' || effect.of.type !== 'feature') {
      continue;
    }
    const offered = listedFeatures(source, effect.of.from, library).map(slugOf);
    for (const slug of new Set([...offered, ...picksOf(build, source, effect.id)])) {
      for (const option of library.bySlug('feature', slug)?.entry.effects ?? []) {
        for (const cost of option.kind === 'action' ? actionCosts(option) : []) {
          const [target] = usesTargets(library, 'feature', cost.resource);
          if (target !== undefined && !ownKeys.has(target.key)) {
            targets.set(target.key, target.name);
          }
        }
      }
    }
  }
  const [only] = targets;
  return only === undefined || targets.size > 1 ? null : { target: only[0], name: only[1] };
}

function removedFeatures(struck: readonly StruckFeature[]): RemovedFeature[] {
  return struck.map(({ entry, source }) => ({ key: featureKey(entry.id), name: entry.entry.name, source, level: entry.entry.level }));
}

// A removed grant named only by a homebrew entry's random id can't be put back until the library has it again.
function removedProficiencies(grants: ListGrants, removed: ReadonlySet<string>): RemovedProficiency[] {
  const shown = (grant: { key: string; missing?: true }) => grant.missing !== true && removed.has(grant.key);
  return [
    ...grants.tools.filter(shown).map((grant) => ({ key: grant.key, name: grant.value.name, source: grant.source, list: 'tools' as const })),
    ...(['languages', 'armor', 'weapons'] as const).flatMap((list) =>
      grants[list].filter(shown).map((grant) => ({ key: grant.key, name: grant.value, source: grant.source, list })),
    ),
  ];
}

function thisItemBonus(
  all: readonly Active[],
  item: Item,
  to: 'ac' | 'attack' | 'damage',
  { modifiers, bonus, state }: { modifiers: Modifiers; bonus: number; state: WhenState },
): number {
  let total = 0;
  for (const { source, effect } of all) {
    if (
      effect.kind === 'bonus' &&
      effect.to === to &&
      effect.weapon === 'thisItem' &&
      source.item?.id === item.id &&
      whenHolds(effect.when ?? 'always', state)
    ) {
      total += evaluate(effect.value, contextOf(source, modifiers, bonus));
    }
  }
  return total;
}

function sizeOf(owners: readonly (LibraryEntryOf<'race' | 'subrace'> | null)[], build: Build, all: readonly Active[]): { value: Size; source: SheetSource } | null {
  for (const owner of owners) {
    if (owner !== null && owner.entry.size !== null) {
      return { value: owner.entry.size, source: { id: owner.id, name: owner.entry.name, level: null } };
    }
  }
  for (const { source, effect } of all) {
    if (effect.kind === 'choose' && effect.of.type === 'size') {
      const { from } = effect.of;
      const picked = picksOf(build, source, effect.id).find((pick): pick is Size => isSize(pick) && from.includes(pick));
      if (picked !== undefined) {
        return { value: picked, source: source.source };
      }
    }
  }
  return null;
}

function recoveryAt(effect: Extract<Effect, { kind: 'resource' }>, level: number): Recovery {
  const reached = (effect.recoveryFrom ?? []).filter((change) => change.level <= level).sort((a, b) => a.level - b.level);
  return reached.at(-1)?.recovery ?? effect.recovery;
}

// What a requirement is checked against on a sheet, at this level: a spellcaster requirement holds with a spellcasting
// line or any spell the sheet has.
export function sheetRequirements(
  sheet: Pick<Sheet, 'features' | 'spells' | 'spellcasting' | 'abilityScores' | 'proficiencies' | 'races' | 'size'>,
  level: number,
): RequirementContext {
  return {
    level,
    features: new Set(sheet.features.flatMap((feature) => (feature.lapsed ? [] : [slugOfId(feature.id)]))),
    spells: new Set(sheet.spells.map((spell) => spell.slug)),
    scores: sheet.abilityScores,
    armor: listKeys(sheet.proficiencies.armor),
    caster: sheet.spellcasting.length > 0 || sheet.spells.length > 0,
    races: new Set(sheet.races),
    // A form's creature size is for display only.
    size: sheet.size !== null && isSize(sheet.size.value) ? sheet.size.value : null,
  };
}

function whenState(items: readonly Item[]): WhenState {
  const categories = items.flatMap((item) => (item.equipped && item.gear?.armor ? [item.gear.armor.category] : []));
  return {
    armor: categories.some((category) => category !== 'shield'),
    mediumArmor: categories.includes('medium'),
    heavyArmor: categories.includes('heavy'),
    shield: categories.includes('shield'),
    weapons: equippedWeapons(items).length,
    proficient: null,
    conscious: true,
  };
}

function equippedArmor(items: readonly Item[]): { item: Item; data: NonNullable<NonNullable<Item['gear']>['armor']> }[] {
  return items.flatMap((item) => (item.equipped && item.gear?.armor ? [{ item, data: item.gear.armor }] : []));
}

// SRD 5.1 p. 63: armour with "Disadvantage" in the Stealth column gives its wearer disadvantage on Dexterity (Stealth)
// checks.
function stealthDisadvantage(item: Item): DerivedAdvantage {
  return {
    kind: 'disadvantage',
    on: 'skill',
    ability: null,
    skill: 'stealth',
    weapon: null,
    against: null,
    source: { id: item.id, name: item.name, level: null },
  };
}

function equippedWeapons(items: readonly Item[]): { item: Item; data: NonNullable<NonNullable<Item['gear']>['weapon']> }[] {
  return items.flatMap((item) => (item.equipped && item.gear?.weapon ? [{ item, data: item.gear.weapon }] : []));
}

interface FeatureOptionContext {
  library: Library;
  feats: ReadonlySet<string>;
  requirements: RequirementContext;
  // Class level per class slug.
  classLevels: ReadonlyMap<string, number>;
}

// The class that owns a feature (its subclass's class for a subclass feature), or null for a feature outside a class.
// A subclass the library lacks gives its own slug, which no class level matches.
function ownerClass(feature: LibraryEntryOf<'feature'>, library: Library): string | null {
  const { owner } = feature.entry;
  if (owner.type !== 'class' && owner.type !== 'subclass') {
    return null;
  }
  return owner.type === 'class' ? owner.slug : (library.bySlug('subclass', owner.slug)?.entry.class ?? owner.slug);
}

// The parts of an option's requirements that fail, or null when they hold. Another feature's options (`childrenOf`)
// keep their class: one with a requirement needs a level in its owner's class and is checked at that level (Tasha's
// p. 79, Eldritch Adept: an invocation's prerequisite is checked against the warlock).
function optionUnmet(
  source: EffectSource,
  from: FeatureChoiceFrom,
  feature: LibraryEntryOf<'feature'>,
  { library, requirements, classLevels }: FeatureOptionContext,
): Unmet | null {
  const { requires } = feature.entry;
  const owner = requires === null || Array.isArray(from) || from === 'children' ? null : ownerClass(feature, library);
  if (owner === null) {
    const needs = unmetRequirement(requires, { ...requirements, level: source.level });
    return needs === null ? null : { needs, levelIn: source.classId === null ? null : slugOfId(source.classId), noClassLevel: false };
  }
  const level = classLevels.get(owner) ?? 0;
  const needs = unmetRequirement(requires, { ...requirements, level });
  return needs === null && level > 0 ? null : { needs: needs ?? {}, levelIn: owner, noClassLevel: level === 0 };
}

// The parts of a feat's requirement that fail, checked at the character level.
function featUnmet(feat: LibraryEntryOf<'feat'> | undefined, requirements: RequirementContext): Unmet | null {
  const needs = unmetRequirement(feat?.entry.requires ?? null, requirements);
  return needs === null ? null : { needs, levelIn: null, noClassLevel: false };
}

// A held pick of a feature or feat choice whose requirement fails now, checked as the choice checks its options.
function invalidPick(source: EffectSource, of: ChoiceSpec, pick: string, context: FeatureOptionContext): InvalidPick | null {
  let unmet: Unmet | null = null;
  if (of.type === 'feature') {
    const feature = context.library.bySlug('feature', pick);
    unmet = feature === undefined ? null : optionUnmet(source, of.from, feature, context);
  } else if (of.type === 'feat') {
    unmet = featUnmet(context.library.bySlug('feat', pick), context.requirements);
  }
  return unmet === null ? null : { pick, ...unmet };
}

// Features a choice offers: children the level allows, whose requirements hold, and not already held unless this
// choice picked them. A listed feature's own level belongs to its owner (a maneuver for Martial Adept), as does the
// level of another feature's options, so only their requirements gate them.
function featureOptions(source: EffectSource, from: FeatureChoiceFrom, picked: readonly string[], context: FeatureOptionContext): string[] {
  const { library, requirements } = context;
  return listedFeatures(source, from, library)
    .filter((feature) => {
      const slug = slugOf(feature);
      return (
        (from !== 'children' || (feature.entry.level ?? 0) <= source.level) &&
        optionUnmet(source, from, feature, context) === null &&
        (!requirements.features.has(slug) || picked.includes(slug))
      );
    })
    .map(slugOf);
}

// Feats a feat choice offers: the library's (with the Feats rule off too, since the choice grants the feat), whose
// requirements hold at the character level, and not held already unless this choice picked them or the feat is
// repeatable (SRD 5.1 Feats: "You can take each feat only once, unless the feat's description says otherwise"). A
// feat's own choice never offers it.
function featChoiceOptions(
  source: EffectSource,
  from: string[] | 'any',
  picked: readonly string[],
  { library, feats, requirements }: FeatureOptionContext,
): string[] {
  const listed = from === 'any' ? library.entries.flatMap((entry) => (entry.type === 'feat' ? [slugOf(entry)] : [])) : from;
  return [...new Set(listed)].filter((slug) => {
    const feat = library.bySlug('feat', slug);
    return (
      feat !== undefined &&
      feat.id !== source.entry.id &&
      requirementMet(feat.entry.requires, requirements) &&
      (!feats.has(slug) || picked.includes(slug) || feat.entry.repeatable === true)
    );
  });
}

// A resistance or immunity is listed once, as on the sheet (Bear Totem repeats Rage's three).
function withoutRepeatedTypes(benefits: readonly StateBenefit[]): StateBenefit[] {
  const seen = new Set<string>();
  return benefits.filter((benefit) => {
    if (benefit.kind !== 'resistance' && benefit.kind !== 'immunity') {
      return true;
    }
    const key = `${benefit.kind}:${matchKey(benefit.kind === 'resistance' ? benefit.damage : benefit.to)}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

interface DeclaredState {
  key: string;
  source: EffectSource;
  effect: Extract<Effect, { kind: 'state' }>;
}

interface StateGate {
  declared: DeclaredState[];
  stops: ReadonlyMap<string, StateStop>;
  keyOf: (source: EffectSource, reference: string) => string | null;
  within: ReadonlyMap<string, string | null>;
  // The held keys whose state holds: a state within another holds only while that one does.
  active: ReadonlySet<string>;
}

function stateGate(
  sources: readonly EffectSource[],
  library: Library,
  held: readonly string[],
  stopOf: (effect: Extract<Effect, { kind: 'state' }>, key: string) => StateStop | null,
): StateGate {
  const declared = activeIn(sources).flatMap(({ source, effect }) =>
    effect.kind === 'state' ? [{ key: `${resourceOwner(source)}#${effect.id}`, source, effect }] : [],
  );
  const stops = new Map(
    declared.flatMap(({ key, effect }) => {
      const stop = stopOf(effect, key);
      return stop === null ? [] : [[key, stop] as const];
    }),
  );
  const keys = new Set(declared.map((state) => state.key));
  const keyOf = (source: EffectSource, reference: string): string | null => {
    if (reference.startsWith('#')) {
      return `${resourceOwner(source)}${reference}`;
    }
    const found = referenceTargets(library, source.entry.type, reference, 'state').map((target) => target.key);
    return found.find((key) => keys.has(key)) ?? found[0] ?? null;
  };
  const within = new Map(
    declared.map(({ key, source, effect }) => [key, effect.within === undefined ? null : keyOf(source, effect.within)]),
  );
  const inState = new Set(held);
  const holds = (key: string, seen: ReadonlySet<string>): boolean => {
    const outer = within.get(key) ?? null;
    return inState.has(key) && !stops.has(key) && (outer === null || (!seen.has(outer) && holds(outer, new Set([...seen, key]))));
  };
  return { declared, stops, keyOf, within, active: new Set(held.filter((key) => holds(key, new Set()))) };
}

// "Archer" for "Starry Form: Archer", as the options of a feature are named.
function optionName(option: string, feature: string): string {
  const prefix = `${feature}: `;
  return option.startsWith(prefix) && option.length > prefix.length ? option.slice(prefix.length) : option;
}

// What a natural weapon names as its source: the feature it comes from, the parent of an option.
function weaponSourceName(entry: LibraryEntry, library: Library): string {
  const parent = entry.type === 'feature' && entry.entry.parent !== null ? library.bySlug('feature', entry.entry.parent) : undefined;
  return parent?.entry.name ?? entry.entry.name;
}

// Why each lapsed pick lapsed: per choice key by pick, and per id of a feat taken at an improvement level.
interface Lapsed extends LapsedPicks {
  picks: ReadonlyMap<string, ReadonlyMap<string, Unmet>>;
  feats: ReadonlyMap<string, Unmet>;
}

const NO_LAPSED: Lapsed = { picks: new Map(), feats: new Map() };

// `lapsed` with the marked picks of `sheet` it lacks, or `lapsed` itself when it has them all.
function withMarked(lapsed: Lapsed, sheet: Sheet): Lapsed {
  const picks = new Map(lapsed.picks);
  const feats = new Map(lapsed.feats);
  let grown = false;
  for (const { key, invalid } of sheet.allChoices) {
    for (const { pick, ...unmet } of invalid) {
      if (picks.get(key)?.has(pick) !== true) {
        picks.set(key, new Map([...(picks.get(key) ?? []), [pick, unmet]]));
        grown = true;
      }
    }
  }
  for (const { id, unmet } of sheet.features) {
    if (unmet !== null && !feats.has(id)) {
      feats.set(id, unmet);
      grown = true;
    }
  }
  return grown ? { picks, feats } : lapsed;
}

function lostIds(before: readonly { id: string }[], now: readonly { id: string }[]): Set<string> {
  const held = new Set(now.map((row) => row.id));
  return new Set(before.flatMap((row) => (held.has(row.id) ? [] : [row.id])));
}

// Requirements are checked with every pick working, then again without the picks that failed until no more fail. A
// lapsed pick stays lapsed for the rest, so a pick that meets its own requirement keeps working and none flip-flops.
export function derive(character: AutomatedCharacter, library: Library, items: readonly Item[]): Sheet {
  const full = deriveWith(character, library, items, NO_LAPSED, null);
  let lapsed = NO_LAPSED;
  let sheet = full;
  for (let next = withMarked(lapsed, sheet); next !== lapsed; next = withMarked(lapsed, sheet)) {
    lapsed = next;
    sheet = deriveWith(character, library, items, lapsed, full);
  }
  return sheet;
}

// `full`: the sheet with every pick working, whose rows the lapsed picks would give.
function deriveWith(character: AutomatedCharacter, library: Library, items: readonly Item[], lapsed: Lapsed, full: Sheet | null): Sheet {
  const { build, overrides } = character;
  // The options picked for the states that hold are held as picked options are, which a second pass collects.
  const unpicked = resolveBuild(build, library, items, new Map(), lapsed);
  const state = whenState(items);
  const stopOf = ({ when, unlessMadeFor, endsOn }: Extract<Effect, { kind: 'state' }>, key: string): StateStop | null => {
    const gear = unlessMadeFor === true ? whenState(items.filter((item) => !item.madeFor.includes(key))) : state;
    const needs = failingWhen(when, gear);
    if (needs !== null) {
      return { kind: 'needs', when: needs };
    }
    const by = heldEnd(endsOn ?? [], character);
    return by === null ? null : { kind: 'ended', by };
  };
  const unpickedGate = stateGate(unpicked.sources, library, character.states, stopOf);
  const statePicks = new Map(Object.entries(character.statePicks).filter(([key]) => unpickedGate.active.has(key)));
  const resolved = statePicks.size === 0 ? unpicked : resolveBuild(build, library, items, statePicks, lapsed);
  const gate = resolved === unpicked ? unpickedGate : stateGate(resolved.sources, library, character.states, stopOf);
  const warnings = [...resolved.warnings];
  const { sources, classes: resolvedClasses } = resolved;
  // Every effect the level allows; `all` is those whose state, if any, holds.
  const ungated = activeIn(sources);
  const declared = new Set(gate.declared.map((state) => state.key));
  const stateKeyOf = gate.keyOf;
  const inState = (source: EffectSource, reference: string) => {
    const key = stateKeyOf(source, reference);
    return key !== null && gate.active.has(key);
  };
  const holdsNow = (source: EffectSource, effect: Effect) => {
    const state = stateOf(effect);
    return state === undefined || inState(source, state);
  };
  const activeOf = (source: EffectSource) => activeEffects(source).filter(({ effect }) => holdsNow(source, effect));
  const all: Active[] = ungated.filter(({ source, effect }) => holdsNow(source, effect));
  // The held state changes by the key of the state each changes, the first one counting for its duration, and the line
  // names each drops by the owner of that state.
  const stateChanges = new Map<string, string>();
  const droppedLines = new Map<string, Set<string>>();
  const missingState = (source: EffectSource, reference: string): Warning => ({
    kind: 'missingState',
    reference,
    owner: referenceOwnerName(library, source.entry.type, reference),
    source: source.source,
  });
  for (const { source, effect } of all) {
    if (effect.kind !== 'stateChange') {
      continue;
    }
    const key = stateKeyOf(source, effect.of);
    if (key === null) {
      warnings.push(missingState(source, effect.of));
      continue;
    }
    if (!stateChanges.has(key)) {
      stateChanges.set(key, effect.lasts);
    }
    const owner = key.slice(0, key.lastIndexOf('#'));
    const target = library.get({ packId: packIdOf(owner), entryId: owner });
    const shown = target === undefined ? [] : lineNames(target.entry);
    for (const name of (effect.drops ?? []).filter((drop) => !shown.includes(drop))) {
      warnings.push({ kind: 'missingLine', name, source: source.source });
    }
    droppedLines.set(owner, new Set([...(droppedLines.get(owner) ?? []), ...(effect.drops ?? [])]));
  }
  // A state an effect holds in, a line is off in or starts, or a state holds within, that no entry declares, and a line a
  // note goes with that its entry doesn't show.
  for (const { source, effect } of ungated) {
    const references = [
      stateOf(effect),
      effect.kind === 'action' ? effect.unlessState : undefined,
      effect.kind === 'action' ? effect.starts : undefined,
      effect.kind === 'state' ? effect.within : undefined,
    ];
    for (const reference of references) {
      if (reference !== undefined && stateKeyOf(source, reference) === null) {
        warnings.push(missingState(source, reference));
      }
    }
    if (effect.kind === 'note' && effect.line !== undefined && !lineNames(source.entry.entry).includes(effect.line)) {
      warnings.push({ kind: 'missingLine', name: effect.line, source: source.source });
    }
  }
  const lineDropped = (source: EffectSource, line: Extract<Effect, { kind: 'action' }>) =>
    droppedLines.get(resourceOwner(source))?.has(lineName(line, source.entry.entry.name)) === true;
  // The name of the state a line is off in while that state holds, or null.
  const offIn = (source: EffectSource, line: Extract<Effect, { kind: 'action' }>): string | null => {
    const key = line.unlessState === undefined ? null : stateKeyOf(source, line.unlessState);
    if (key === null || !gate.active.has(key)) {
      return null;
    }
    return gate.declared.find((declaredState) => declaredState.key === key)?.effect.name ?? key.slice(key.lastIndexOf('#') + 1);
  };
  const holderKeyOf = (source: EffectSource, reference: string): string | null => {
    const key = reference.startsWith('#') ? `${resourceOwner(source)}${reference}` : holderTarget(library, source.entry.type, reference);
    return key === null ? null : takenOverHolder(key, resolved.replacedBy);
  };
  const level = Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, resolvedClasses.reduce((sum, cls) => sum + cls.level, 0)));
  const bonus = proficiencyBonus(level);
  const racial = racialScores(build, all, library.ruleOn(CUSTOM_ORIGIN_RULE_ID));
  const { scores, breakdown } = abilityScores(build, overrides, all, resolvedClasses, racial);
  const modifiers = perAbility((ability) => abilityModifier(scores[ability]));
  const removed = new Set(build.removed);
  const valueOf = (source: EffectSource, value: Parameters<typeof evaluate>[0]) =>
    evaluate(value, contextOf(source, modifiers, bonus));

  const [first] = resolvedClasses;
  const savesGranted = saveGrants(
    first === undefined ? null : { id: first.entry.id, name: first.entry.entry.name, saves: first.entry.entry.progression.saves },
    sources,
  );
  const saves = perAbility((ability) => {
    const grant = savesGranted.get(ability);
    const override = overrides.saveProficiencies[ability];
    const proficient = override ?? (grant !== undefined && !removed.has(`save:${ability}`));
    const bonuses = bonusParts(all, modifiers, bonus, {
      to: 'save',
      state: { ...state, proficient },
      narrow: (effect) => effect.ability === undefined || effect.ability === ability,
      roll: true,
    });
    return {
      proficient,
      bonus: sumOf(bonuses, savingThrowBonus(scores[ability], proficient, bonus)),
      bonuses,
      source: grant ?? null,
      edited: override !== undefined,
    };
  });
  // SRD 5.1, Death Saving Throws: it "isn't tied to any ability score", "aided only by spells and features that
  // improve your chances of succeeding on a saving throw". An item's bonus to all saves (Cloak of Protection) counts too,
  // a reading of that text. The character is unconscious, so `conscious` bonuses (Aura of Protection) stay out.
  const deathSaveBonuses = bonusParts(all, modifiers, bonus, {
    to: 'save',
    state: { ...state, proficient: false, conscious: false },
    narrow: (effect) => effect.ability === undefined,
    byEntry: true,
    roll: true,
  });
  const skillsGranted = skillGrants(build, sources);
  const heldSkill = (skill: SkillId): SkillProficiency => {
    const grant = skillsGranted.get(skill);
    return grant !== undefined && !removed.has(grant.key) ? grant.value : 'none';
  };
  const skills = perSkill((skill) => {
    const grant = skillsGranted.get(skill);
    const override = overrides.skills[skill];
    const skillLevel = override ?? heldSkill(skill);
    const narrow = (effect: BonusEffect) =>
      (effect.skill === undefined || effect.skill === skill) && (effect.ability === undefined || effect.ability === SKILL_ABILITY[skill]);
    const kept = rollParts(all, modifiers, bonus, {
      to: 'skill',
      state: { ...state, proficient: skillLevel !== 'none' },
      narrow,
      roll: true,
    });
    const bonuses = kept.map(({ part }) => part);
    return {
      level: skillLevel,
      halfProficiency: skillLevel === 'none' && kept.some(({ half }) => half),
      bonus: sumOf(bonuses, skillBonus(scores[SKILL_ABILITY[skill]], skillLevel, bonus)),
      bonuses,
      source: grant?.source ?? null,
      edited: override !== undefined,
    };
  });
  // A check without a skill: skill bonuses that name no skill hold (Jack of All Trades, Remarkable Athlete).
  const checks = perAbility((ability) => {
    const bonuses = bonusParts(all, modifiers, bonus, {
      to: 'skill',
      state: { ...state, proficient: false },
      narrow: (effect) => effect.skill === undefined && (effect.ability === undefined || effect.ability === ability),
      byEntry: true,
      roll: true,
    });
    return { bonus: sumOf(bonuses, modifiers[ability]), bonuses };
  });
  const passiveBonuses = bonusParts(all, modifiers, bonus, { to: 'passivePerception', state });
  const grants = listGrants(build, sources, library);
  // Named after the lapsed entry itself, which is what isn't working.
  const lapsedGrants = listGrants(
    build,
    resolved.lapsed.map((source) => ({ ...source, source: { id: source.entry.id, name: source.entry.entry.name, level: null } })),
    library,
  );
  const proficiencies = sourcedLists(grants, character.proficiencies, removed, lapsedGrants);

  const hitPointLevels: HitPointLevel[] = resolvedClasses.flatMap((cls) =>
    cls.build.levels.map((buildLevel) => ({
      characterLevel: buildLevel.characterLevel,
      die: cls.entry.entry.hitDie,
      hitPoints: buildLevel.hitPoints,
    })),
  );
  const hitPointBonuses = bonusParts(all, modifiers, bonus, { to: 'maxHitPoints', state });
  const maxHp = maxHitPoints(hitPointLevels, modifiers.con, sumOf(hitPointBonuses));
  const hitDice = Object.fromEntries(HIT_DICE.map((die) => [die, 0])) as Record<HitDie, number>;
  for (const { die } of hitPointLevels) {
    hitDice[die] += 1;
  }

  const armorWorn = equippedArmor(items);
  const equipped: EquippedArmor[] = armorWorn.map(({ item, data }) => ({
    name: item.name,
    armor: { ...data, bonus: data.bonus + thisItemBonus(all, item, 'ac', { modifiers, bonus, state }) },
  }));
  const formulas: AcFormula[] = [];
  const acBonuses: AcBonus[] = [];
  for (const { source, effect } of all) {
    if (effect.kind === 'armorClass') {
      formulas.push({ source: source.source.name, base: effect.base, add: effect.add, shield: effect.shield, when: effect.when });
    } else if (effect.kind === 'bonus' && effect.to === 'ac' && effect.weapon === undefined) {
      acBonuses.push({ source: source.source.name, value: valueOf(source, effect.value), when: effect.when ?? 'always' });
    }
  }
  const ac = armorClass({
    abilityModifiers: modifiers,
    strength: scores.str,
    equipped,
    formulas,
    bonuses: acBonuses,
    armorProficiencies: listKeys(proficiencies.armor),
    weapons: state.weapons,
    override: overrides.armorClass,
  });
  warnings.push(...ac.warnings.map((warning): Warning => ({ kind: 'armor', warning })));

  let walk: Sheet['speed']['base'] = { source: null, value: DEFAULT_SPEED };
  const speedBonuses: BonusPart[] = [];
  for (const { source, effect } of all) {
    if (effect.kind !== 'speed' || effect.mode !== 'walk') {
      continue;
    }
    if (typeof effect.set === 'number' && (walk.source === null || effect.set > walk.value)) {
      walk = { source: source.source, value: effect.set };
    }
    if (effect.bonus !== undefined && whenHolds(effect.when ?? 'always', state)) {
      speedBonuses.push({ source: source.source, value: valueOf(source, effect.bonus) });
    }
  }
  for (const { item, data } of armorWorn) {
    if (tooHeavy(data, scores.str)) {
      speedBonuses.push({ source: { id: item.id, name: item.name, level: null }, value: -HEAVY_ARMOR_SLOWDOWN });
    }
  }
  const speed = {
    value: overrides.speed ?? sumOf(speedBonuses, walk.value),
    edited: overrides.speed !== null,
    base: walk,
    bonuses: speedBonuses,
  };
  // Per other mode, the largest speed a source sets (`walk`: the walking speed as the sheet shows it) and its bonuses.
  const speeds: Sheet['speeds'] = OTHER_SPEED_MODES.flatMap((mode) => {
    let set: { value: number; source: SheetSource } | null = null;
    let added = 0;
    for (const { source, effect } of all) {
      if (effect.kind !== 'speed' || effect.mode !== mode) {
        continue;
      }
      const value = effect.set === 'walk' ? speed.value : effect.set;
      if (value !== undefined && (set === null || value > set.value)) {
        set = { value, source: source.source };
      }
      if (effect.bonus !== undefined && whenHolds(effect.when ?? 'always', state)) {
        added += valueOf(source, effect.bonus);
      }
    }
    return set === null ? [] : [{ mode, value: set.value + added, source: set.source }];
  });
  const initiativeBonuses = bonusParts(all, modifiers, bonus, { to: 'initiative', state: { ...state, proficient: false }, roll: true });
  const initiative = {
    value: overrides.initiative ?? sumOf(initiativeBonuses, modifiers.dex),
    edited: overrides.initiative !== null,
    dexterity: modifiers.dex,
    bonuses: initiativeBonuses,
  };

  const senses = new Map<string, Sheet['senses'][number]>();
  const longest = (sense: string, range: number, source: SheetSource) => {
    const held = senses.get(sense);
    if (held === undefined || held.range < range) {
      senses.set(sense, { sense, range, source });
    }
  };
  const resistances: Sheet['resistances'] = [];
  const immunities: Sheet['immunities'] = [];
  for (const { source, effect } of all) {
    if (effect.kind === 'sense' && effect.bonus === undefined) {
      longest(effect.sense, effect.range, source.source);
    } else if (effect.kind !== 'resistance' && effect.kind !== 'immunity') {
      continue;
    } else if (!whenHolds(effect.when ?? 'always', state)) {
      continue;
    } else if (effect.kind === 'resistance' && !resistances.some((held) => matchKey(held.damage) === matchKey(effect.damage))) {
      resistances.push({ damage: effect.damage, source: source.source });
    } else if (effect.kind === 'immunity' && !immunities.some((held) => matchKey(held.to) === matchKey(effect.to))) {
      immunities.push({ to: effect.to, source: source.source });
    }
  }
  const quietCategories = new Set<ArmorClass>(all.flatMap(({ effect }) => (effect.kind === 'quietArmor' ? [effect.category] : [])));
  const advantages = withoutRepeatedMarkers([
    ...all.flatMap(({ source, effect }): DerivedAdvantage[] =>
      isAdvantageEffect(effect) && failingWhen(effect.when, state) === null ? [{ ...markerOf(effect), source: entrySource(source) }] : [],
    ),
    ...armorWorn.flatMap(({ item, data }): DerivedAdvantage[] =>
      data.stealthDisadvantage && !quietCategories.has(data.category) ? [stealthDisadvantage(item)] : [],
    ),
  ]);
  const heldRanges = new Map([...senses].map(([sense, { range }]) => [sense, range]));
  for (const { source, effect } of all) {
    if (effect.kind === 'sense' && effect.bonus !== undefined) {
      const held = heldRanges.get(effect.sense);
      longest(effect.sense, held === undefined ? effect.range : Math.max(effect.range, held + effect.bonus), source.source);
    }
  }

  const casters = resolvedClasses.flatMap((cls) =>
    cls.spellcasting === null ? [] : [{ spellcasting: cls.spellcasting, level: cls.level }],
  );
  const slots = spellSlots(casters).map((max, index) => overrides.spellSlots[index + 1] ?? max);
  const pactClass = resolvedClasses.find((cls) => cls.spellcasting?.factor === 'pact');
  const pact = pactClass === undefined ? { count: 0, level: 0 } : pactSlots(pactClass.level);
  // A class's ability from a source outside the classes (Eldritch Adept's invocation) is the first casting class's.
  const firstCaster = resolvedClasses.find((cls) => cls.spellcasting !== null && cls.level >= cls.spellcasting.startsAt);
  const castingAbility = (source: EffectSource, ability: Ability | 'spellcasting'): Ability | null => {
    if (ability !== 'spellcasting') {
      return ability;
    }
    const own = source.classId === null ? firstCaster : resolvedClasses.find((cls) => cls.entry.id === source.classId);
    return own?.spellcasting?.ability ?? null;
  };

  const notedOf = (source: EffectSource): NotedEntry<FeatureNote>['notes'][number][] =>
    activeOf(source).flatMap(({ effect }) => {
      if (effect.kind !== 'note') {
        return [];
      }
      const value = effect.perLevel[Math.min(source.level, effect.perLevel.length) - 1];
      const state = stateOf(effect);
      return value === undefined
        ? []
        : [{ line: effect.line, state: state === undefined ? null : stateKeyOf(source, state), note: { label: effect.label, value } }];
    });
  const notesOf = (source: EffectSource): FeatureNote[] => notedOf(source).map(({ note }) => note);
  const spells: DerivedSpell[] = [];
  // The class whose spellcasting casts each derived spell, null outside a class.
  const spellClasses = new Map<string, string | null>();
  const resources: DerivedResource[] = [];
  // SRD 5.1 p. 57: a feature gained again from another class gives no extra uses, so a shared pool takes the largest.
  const addResource = (id: string, name: string, max: number, pool: boolean, recovery: Recovery, source: SheetSource) => {
    const override = overrides.resources[id];
    const value = override ?? max;
    if (value <= 0) {
      return;
    }
    const index = resources.findIndex((resource) => resource.id === id);
    const held = resources[index];
    const resource = { id, name, max: value, edited: override !== undefined, pool, recovery, source, fedBy: [] };
    if (held === undefined) {
      resources.push(resource);
    } else if (id.startsWith(SHARED_PREFIX) && !held.edited && value > held.max) {
      resources[index] = resource;
    }
  };
  const addSpell = (
    source: EffectSource,
    key: string,
    slug: string,
    always: boolean,
    ability: Ability | 'spellcasting',
    freeCasts: FreeCasts | undefined,
    bookClass: string | null = null,
    castLevel: number | null = null,
  ) => {
    const entry = library.bySlug('spell', slug);
    if (entry === undefined) {
      warnings.push({ kind: 'missingSlug', type: 'spell', slug, source: source.source });
      return;
    }
    const book = entry.entry.level > 0 ? bookClass : null;
    // Tasha's Cauldron p. 80, Shadow Touched: a spell learned outside a class isn't among its prepared spells.
    const ready = always || source.classId === null;
    const byClass = always && source.classId !== null;
    const casts: FreeCast[] = [];
    if (freeCasts !== undefined) {
      const resource = `${resourceOwner(source)}#spell:${slug}`;
      addResource(resource, entry.entry.name, valueOf(source, freeCasts.max), false, freeCasts.recovery, source.source);
      casts.push({ resource, source: source.source, classId: source.classId, ability: castingAbility(source, ability), castLevel: freeCasts.castLevel ?? null });
    }
    const held = spells.find((spell) => spell.slug === slug);
    if (held !== undefined) {
      held.alwaysPrepared ||= ready;
      held.alwaysPreparedByClass ||= byClass;
      held.book ??= book;
      held.freeCasts.push(...casts.filter((cast) => !held.freeCasts.some((other) => other.resource === cast.resource)));
      return;
    }
    spells.push({
      id: `${key}:${slug}`,
      source: key,
      from: source.source,
      slug,
      name: entry.entry.name,
      level: entry.entry.level,
      concentration: entry.entry.concentration,
      ritual: entry.entry.ritual,
      libraryRef: libraryRefOf(entry),
      alwaysPrepared: ready,
      alwaysPreparedByClass: byClass,
      book,
      ability: castingAbility(source, ability),
      freeCasts: casts,
      castLevel,
    });
    spellClasses.set(`${key}:${slug}`, source.classId ?? (ability === 'spellcasting' ? (firstCaster?.entry.id ?? null) : null));
  };
  for (const cls of resolvedClasses) {
    if (cls.spellcasting === null) {
      continue;
    }
    const source: EffectSource = {
      entry: cls.entry,
      effects: [],
      source: { id: cls.entry.id, name: cls.entry.entry.name, level: null },
      level: cls.level,
      classId: cls.entry.id,
      item: null,
      replacedKinds: [],
      strikable: false,
      take: 1,
    };
    for (const slug of cls.build.spellsKnown) {
      addSpell(source, `${cls.entry.id}#spellsKnown`, slug, false, 'spellcasting', undefined, cls.spellcasting.book === undefined ? null : cls.entry.id);
    }
  }
  // PHB p. 119: a feature that adds a spell to the class's spellbook (Undead Thralls, Shapechanger) gives a book spell.
  const bookOf = (classId: string | null) =>
    resolvedClasses.some((cls) => cls.entry.id === classId && cls.spellcasting?.book !== undefined) ? classId : null;
  for (const { source, effect, index } of all) {
    if (effect.kind === 'spells') {
      for (const grant of effect.spells) {
        if ((grant.from ?? 1) <= source.level) {
          addSpell(
            source,
            `${source.entry.id}#${String(index)}`,
            grant.spell,
            grant.prepared === 'always',
            effect.ability,
            grant.freeCasts,
            grant.prepared === 'known' ? bookOf(source.classId) : null,
            grant.castLevel ?? null,
          );
        }
      }
    } else if (effect.kind === 'choose' && effect.of.type === 'spell') {
      for (const slug of picksOf(build, source, effect.id)) {
        addSpell(source, choiceKey(source.entry.id, effect.id, source.take), slug, false, effect.of.ability, effect.of.freeCasts);
      }
    }
  }
  const lapsedSpells = full === null ? new Set<string>() : lostIds(full.spells, spells);
  const heldSpells = character.spells.filter((spell) => !lapsedSpells.has(spell.id));
  const unlimitedResources: UnlimitedResource[] = [];
  const feeds: (FedPool & PoolFeed & { pool: boolean; recovery: Recovery })[] = [];
  for (const { source, effect } of all) {
    if (effect.kind === 'resource') {
      const id = resourceKey(resourceOwner(source), effect);
      const fed = poolFedBy(source, build, library);
      if (fed !== null) {
        const pool = effect.pool ?? false;
        feeds.push({ ...fed, max: valueOf(source, effect.max), pool, recovery: recoveryAt(effect, source.level), source: source.source, notes: notesOf(source) });
      } else if (overrides.resources[id] === undefined && isUnlimitedAt(effect.max, source.level)) {
        unlimitedResources.push({ id, name: effect.name, source: source.source });
      } else {
        addResource(id, effect.name, valueOf(source, effect.max), effect.pool ?? false, recoveryAt(effect, source.level), source.source);
      }
    }
  }
  for (const source of sources) {
    if (source.item !== null && source.entry.type === 'magic-item' && source.entry.entry.charges !== null) {
      const { charges } = source.entry.entry;
      addResource(`item:${source.item.id}`, source.item.name, charges.max, true, charges.recovery, source.source);
    }
  }
  for (const feed of feeds) {
    const held = resources.find((resource) => resource.id === feed.target);
    if (held === undefined) {
      addResource(feed.target, feed.name, feed.max, feed.pool, feed.recovery, feed.source);
    } else if (!held.edited) {
      held.max += feed.max;
      held.fedBy.push({ source: feed.source, max: feed.max, notes: feed.notes });
    }
  }

  const spellcasting: SpellcastingSource[] = [];
  const castingLine = (key: string, name: string, ability: Ability) => {
    const attackOverride = overrides.spellAttack[key];
    const dcOverride = overrides.spellDc[key];
    return {
      key,
      name,
      ability,
      attack: attackOverride ?? spellAttackBonus(modifiers[ability], bonus) + sumBonus(all, modifiers, bonus, { to: 'spellAttack', state }),
      dc: dcOverride ?? spellSaveDc(modifiers[ability], bonus) + sumBonus(all, modifiers, bonus, { to: 'spellDc', state }),
      edited: { attack: attackOverride !== undefined, dc: dcOverride !== undefined },
    };
  };
  const spellLevelOf = (slug: string) => library.bySlug('spell', slug)?.entry.level ?? null;
  // A known spell the library lacks would look like one still to pick.
  const raisesClassSpells = !hasMissingContent(warnings);
  const classSpellChoices: OpenChoice[] = [];
  const preparing: (PreparingLine & { line: SpellcastingSource; max: number; list: SpellList })[] = [];
  const struckFeature = (entryId: string) => removed.has(featureKey(entryId));
  const inLibrary = (slug: string) => library.bySlug('spell', slug) !== undefined;
  const classLists = Object.fromEntries(
    library.entries.flatMap((entry) => (entry.type === 'class' ? [slugOf(entry)] : [])).map((slug) => [slug, spellListOf(slug, listAdditions(slug, [], library, struckFeature), inLibrary)]),
  );
  for (const cls of resolvedClasses) {
    const casting = cls.spellcasting;
    if (casting === null || cls.level < casting.startsAt) {
      continue;
    }
    const known = cls.build.spellsKnown.map(spellLevelOf);
    const levelled = known.filter((spellLevel) => spellLevel !== null && spellLevel > 0).length;
    const table = (values: number[] | null, have: number) => (values === null ? null : { have, max: values[cls.level - 1] ?? 0 });
    const cantripsKnown = table(casting.cantripsKnown, known.filter((spellLevel) => spellLevel === 0).length);
    const spellsKnown = table(casting.spellsKnown, levelled);
    if (raisesClassSpells) {
      classSpellChoices.push(
        ...classSpellsOpen(cls, casting, cantripsKnown, 'cantrips', spellLevelOf),
        ...classSpellsOpen(cls, casting, spellsKnown, 'spells', spellLevelOf),
      );
    }
    const preparedMax = preparedCount(casting.prepares, modifiers[casting.ability], cls.level);
    const own = all.flatMap(({ source, effect }) => (effect.kind === 'spellList' && source.classId === cls.entry.id ? [effect] : []));
    const list = spellListOf(casting.list, [...own, ...listAdditions(casting.list, own, library, struckFeature)], inLibrary);
    const bookSpells = spells.filter((spell) => spell.book === cls.entry.id);
    const line: SpellcastingSource = {
      ...castingLine(cls.entry.id, cls.entry.entry.name, casting.ability),
      list,
      // PHB p. 164: a multiclassed character prepares for each class as if single-classed.
      listUpTo: casting.prepares !== null && casting.book === undefined ? classMaxSpellLevel(casting, cls.level) : null,
      cantripsKnown,
      spellsKnown,
      book:
        casting.book === undefined
          ? null
          : {
              have: bookSpells.length,
              free: bookFree(casting.book, casting.startsAt, cls.level),
              granted: bookSpells.filter((spell) => !cls.build.spellsKnown.includes(spell.slug)).length,
              maxLevel: classMaxSpellLevel(casting, cls.level),
            },
      schools: casting.schools ?? null,
      prepared: null,
    };
    spellcasting.push(line);
    if (preparedMax !== null) {
      preparing.push({
        key: cls.entry.id,
        upTo: classMaxSpellLevel(casting, cls.level),
        ownSource: `${cls.entry.id}#spellsKnown`,
        book: casting.book === undefined ? null : new Set(bookSpells.map((spell) => spell.id)),
        line,
        max: preparedMax,
        list,
      });
    }
  }
  const candidates = heldSpells.flatMap((spell): PreparedCandidate[] => {
    if (spell.level === 0 || !spell.prepared || spell.alwaysPrepared) {
      return [];
    }
    const entry = spell.libraryRef === null ? undefined : library.get(spell.libraryRef);
    const classes = preparingLines(preparing, spell, (each) => entry?.type !== 'spell' || onSpellList(each.list, entry));
    const book = preparing.find((each) => each.book !== null && (each.ownSource === spell.source || each.book.has(spell.id)));
    const keys = classes.map((each) => each.key);
    const picked = spell.countsFor !== null && keys.includes(spell.countsFor) ? spell.countsFor : null;
    return [{ id: spell.id, classes: keys, countsFor: picked ?? book?.key ?? null }];
  });
  const preparedClasses = new Map(candidates.map(({ id, classes }) => [id, classes]));
  const preparedFor = assignPrepared(
    preparing.map(({ key, max }) => ({ key, max })),
    candidates,
  );
  const preparedHave = new Map<string, number>();
  for (const key of preparedFor.values()) {
    preparedHave.set(key, (preparedHave.get(key) ?? 0) + 1);
  }
  for (const { line, max } of preparing) {
    line.prepared = { have: preparedHave.get(line.key) ?? 0, max };
  }
  for (const { source, effect } of all) {
    let ability: Ability | 'spellcasting' | null = null;
    if (effect.kind === 'spells') {
      ability = effect.ability;
    } else if (effect.kind === 'choose' && effect.of.type === 'spell') {
      ability = effect.of.ability;
    }
    if (ability === null || ability === 'spellcasting' || (source.classId !== null && spellcasting.some((line) => line.key === source.classId))) {
      continue;
    }
    const key = source.source.id;
    if (!spellcasting.some((line) => line.key === key)) {
      spellcasting.push({ ...castingLine(key, source.source.name, ability), list: null, listUpTo: null, cantripsKnown: null, spellsKnown: null, book: null, schools: null, prepared: null });
    }
  }
  const listLines = spellcasting.flatMap(({ key, list, listUpTo }) => (list === null || listUpTo === null ? [] : [{ key, list, listUpTo }]));
  const listSpells: ListSpell[] = [];
  for (const entry of listLines.length === 0 ? [] : library.entries) {
    if (entry.type !== 'spell' || library.bySlug('spell', slugOf(entry)) !== entry || entry.entry.level === 0) {
      continue;
    }
    const classes = listLines.filter((line) => entry.entry.level <= line.listUpTo && onSpellList(line.list, entry)).map((line) => line.key);
    if (classes.length > 0) {
      const { name, level, concentration, ritual } = entry.entry;
      listSpells.push({ slug: slugOf(entry), name, level, concentration, ritual, libraryRef: libraryRefOf(entry), classes });
    }
  }

  // A free cast or a granted spell takes its source's spellcasting line, else its class's, so that line's edits count
  // too.
  const castingNumbers = (source: SheetSource, classId: string | null, ability: Ability) => {
    const lineOf = (key: string | null) => spellcasting.find((line) => line.key === key && line.ability === ability);
    return lineOf(source.id) ?? lineOf(classId) ?? castingLine(source.id, source.name, ability);
  };
  // A spell copied in by hand takes the line of the class it counts for, else of the class picked for it, else of the
  // first class that could prepare it, else of the first class whose list has it and that doesn't prepare, else of the
  // first class whose list has it, else of the first class. A spellbook spell takes the line of the class it counts for.
  const classLines = spellcasting.filter((line) => resolvedClasses.some((cls) => cls.entry.id === line.key));
  const spellCasting = (spell: Spell, entry: LibraryEntryOf<'spell'>): { attack: number; dc: number; ability: Ability; classId: string | null } | null => {
    const held = spells.find((derived) => derived.id === spell.id);
    const counted = held === undefined || held.book === null ? undefined : classLines.find((each) => each.key === preparedFor.get(spell.id));
    if (counted !== undefined) {
      return { ...counted, classId: counted.key };
    }
    if (held === undefined) {
      const onList = classLines.filter((each) => each.list !== null && onSpellList(each.list, entry));
      const line =
        classLines.find((each) => each.key === preparedFor.get(spell.id)) ??
        onList.find((each) => each.key === spell.countsFor) ??
        preparingLines(preparing, spell, (each) => onSpellList(each.list, entry))[0]?.line ??
        onList.find((each) => !preparing.some((prepares) => prepares.key === each.key)) ??
        onList[0] ??
        classLines[0];
      return line === undefined ? null : { ...line, classId: line.key };
    }
    if (held.ability === null) {
      return null;
    }
    const classId = spellClasses.get(held.id) ?? null;
    return { ...castingNumbers(held.from, classId, held.ability), classId };
  };

  const size = sizeOf([...resolved.subraces.toReversed(), resolved.race], build, all);
  const races = [resolved.race, ...resolved.subraces].flatMap((entry) => (entry === null ? [] : [slugOf(entry)]));
  const optionContext: FeatureOptionContext = {
    library,
    feats: new Set(sources.flatMap((source) => (source.entry.type === 'feat' ? [slugOf(source.entry)] : []))),
    requirements: {
      level,
      features: new Set(sources.flatMap((source) => (source.entry.type === 'feature' ? [slugOf(source.entry)] : []))),
      spells: new Set(spells.map((spell) => spell.slug)),
      scores,
      armor: listKeys(proficiencies.armor),
      caster: spellcasting.length > 0 || spells.length > 0,
      races: new Set(races),
      size: size?.value ?? null,
    },
    classLevels: new Map(resolvedClasses.map((cls) => [slugOf(cls.entry), cls.level])),
  };
  const choiceOptions =(source: EffectSource, of: ChoiceSpec, picked: readonly string[]): string[] | null => {
    switch (of.type) {
      case 'feature':
        return featureOptions(source, of.from, picked, optionContext);
      case 'feat':
        return featChoiceOptions(source, of.from, picked, optionContext);
      case 'skill':
        return of.from === 'any' ? [...SKILL_IDS] : of.from;
      case 'ability':
        if (!isRacial(source)) {
          return of.from === 'any' ? [...ABILITIES] : of.from;
        }
        return ABILITIES.filter(
          (ability) =>
            picked.includes(ability) ||
            ((of.from === 'any' || of.from.includes(ability) || racial.freed.has(ability)) && !racial.taken.has(ability)),
        );
      case 'expertise': {
        // A skill set by hand counts as proficient; one the rules already give expertise is not offered again.
        const proficient = SKILL_IDS.filter(
          (skill) => picked.includes(skill) || (heldSkill(skill) !== 'expertise' && (overrides.skills[skill] ?? heldSkill(skill)) !== 'none'),
        );
        if (of.from === 'proficient') {
          return proficient;
        }
        return of.from.flatMap((option) => {
          if (typeof option === 'string') {
            return proficient.includes(option) ? [option] : [];
          }
          const key = `${TOOL_PICK_PREFIX}${option.tool}`;
          const offered = grants.tools.some((tool) => tool.key === key && (picked.includes(key) || tool.value.proficiency === 'proficient'));
          return offered ? [key] : [];
        });
      }
      default:
        return Array.isArray(of.from) ? of.from : null;
    }
  };
  const choiceGrants = proficiencyGrants(build, sources.filter((source) => source.item === null));
  // Missing content can make a requirement look unmet, so nothing is marked then.
  const checksRequirements = !hasMissingContent(resolved.warnings);
  const improvementFeats = new Set(
    build.classes.flatMap((buildClass) => buildClass.levels.flatMap(({ improvement }) => (improvement?.kind === 'feat' ? [improvement.feat.entryId] : []))),
  );
  const improvementUnmet = (source: EffectSource): Unmet | null =>
    checksRequirements && source.entry.type === 'feat' && improvementFeats.has(source.entry.id)
      ? (featUnmet(source.entry, optionContext.requirements) ?? lapsed.feats.get(source.entry.id) ?? null)
      : null;
  const lapsedPick = (key: string, pick: string): InvalidPick[] => {
    const unmet = lapsed.picks.get(key)?.get(pick);
    return unmet === undefined ? [] : [{ pick, ...unmet }];
  };
  const choicesOf = (source: EffectSource): OpenChoice[] =>
    activeEffects(source).flatMap(({ effect }) => {
      if (effect.kind !== 'choose') {
        return [];
      }
      const key = choiceKey(source.entry.id, effect.id, source.take);
      const picked = build.picks[key] ?? [];
      const wasted = [...alsoFrom({ key, spec: effect.of, picked }, choiceGrants).keys()];
      return [
        {
          key,
          source: source.source,
          classId: source.classId,
          spec: effect.of,
          count: valueOf(source, effect.count),
          picked,
          wasted,
          invalid: checksRequirements ? picked.flatMap((pick) => invalidPick(source, effect.of, pick, optionContext) ?? lapsedPick(key, pick)) : [],
          options: choiceOptions(source, effect.of, picked),
          classSpells: null,
        },
      ];
    });
  const resourceKeyOf = (source: EffectSource, uses: string): string | null => {
    if (uses.startsWith('#')) {
      const own = source.effects.find((effect): effect is ResourceEffect => effect.kind === 'resource' && `#${effect.id}` === uses);
      return own === undefined ? `${resourceOwner(source)}${uses}` : resourceKey(resourceOwner(source), own);
    }
    const keys = usesTargets(library, source.entry.type, uses).map((target) => target.key);
    const held = (key: string) => resources.some((resource) => resource.id === key) || unlimitedResources.some((resource) => resource.id === key);
    return keys.find(held) ?? keys[0] ?? null;
  };
  const regainOf = (source: EffectSource, regain: Regain): LineRegain => {
    const keyOf = (uses: string) => resourceKeyOf(source, uses) ?? uses;
    const { afterShortRest = false } = regain;
    switch (regain.kind) {
      case 'slots': {
        const { maxLevel, price } = regain;
        const highest = maxLevel === undefined ? SPELL_LEVELS : maxLevel.kind === 'rolled' ? maxLevel.die : valueOf(source, maxLevel);
        return {
          kind: 'slots',
          of: regain.of ?? 'spell',
          all: regain.all ?? false,
          count: regain.count ?? null,
          levels: regain.levels === undefined ? null : valueOf(source, regain.levels),
          maxLevel: Math.min(SPELL_LEVELS, highest, price?.perLevel.length ?? SPELL_LEVELS),
          rolled: maxLevel?.kind === 'rolled' ? maxLevel.die : null,
          price: price === undefined ? null : { resource: keyOf(price.resource), perLevel: price.perLevel },
          optional: regain.optional ?? false,
          afterShortRest,
        };
      }
      case 'resource':
        return {
          kind: 'resource',
          resource: keyOf(regain.resource),
          amount: regain.amount ?? 1,
          afterShortRest,
          onInitiative: regain.onInitiative === 'noneLeft',
        };
      case 'fromSlot':
        return {
          kind: 'fromSlot',
          of: regain.of ?? 'spell',
          resource: keyOf(regain.resource),
          perLevel: regain.perLevel ?? null,
          afterShortRest,
        };
    }
  };
  const regainUnheld = (regain: LineRegain | null): boolean => {
    if (regain === null) {
      return false;
    }
    const key = regain.kind === 'slots' ? (regain.price?.resource ?? null) : regain.resource;
    return key !== null && !resources.some((resource) => resource.id === key);
  };
  const features: DerivedFeature[] = [];
  const actions: ActionLine[] = [];
  const allChoices: OpenChoice[] = [];
  const lapsedSources = new Set(resolved.lapsed);
  const notedLines: { lines: Omit<ActionLine, 'notes'>[]; notes: NotedEntry<FeatureNote>['notes']; named: string[] }[] = [];
  for (const source of [...sources, ...resolved.lapsed]) {
    const working = !lapsedSources.has(source);
    const notes = working ? notesOf(source) : [];
    const entryChoices = choicesOf(source);
    allChoices.push(...entryChoices);
    const choices =
      source.entry.type === 'class' ? [...entryChoices, ...classSpellChoices.filter((choice) => choice.classId === source.entry.id)] : entryChoices;
    if (source.item !== null) {
      features.push({
        id: `item:${source.item.id}`,
        name: source.item.name,
        source: source.source,
        level: null,
        text: source.entry.entry.text,
        notes,
        choices,
        removeKey: null,
        unmet: null,
        lapsed: false,
      });
    } else if (source.entry.type === 'feature' || source.entry.type === 'feat') {
      features.push({
        id: source.entry.id,
        name: source.entry.entry.name,
        source: source.source,
        level: source.entry.type === 'feature' ? source.entry.entry.level : null,
        text: source.entry.entry.text,
        notes,
        choices,
        removeKey: source.strikable ? featureKey(source.entry.id) : null,
        unmet: improvementUnmet(source),
        lapsed: !working,
      });
    } else if (hasOwnerRow(source.entry.type, notes, choices)) {
      features.push({ id: source.entry.id, name: source.entry.entry.name, source: source.source, level: null, text: [], notes, choices, removeKey: null, unmet: null, lapsed: false });
    }
    const lines: Omit<ActionLine, 'notes'>[] = [];
    for (const { effect } of working ? activeOf(source) : []) {
      if (effect.kind === 'action' && !lineDropped(source, effect)) {
        const costs = actionCosts(effect).map(({ resource, amount }) => ({ resource: resourceKeyOf(source, resource), amount }));
        const unlimited = (key: string | null) => unlimitedResources.some((resource) => resource.id === key);
        const limited = costs.filter((cost) => !unlimited(cost.resource));
        const held = limited.flatMap(({ resource, amount }) =>
          resource !== null && resources.some((each) => each.id === resource) ? [{ resource, amount }] : [],
        );
        const starts = effect.starts === undefined ? null : stateKeyOf(source, effect.starts);
        const regain = effect.regain === undefined ? null : regainOf(source, effect.regain);
        lines.push({
          type: effect.type,
          name: lineName(effect, source.entry.entry.name),
          source: source.source,
          costs: held.length === limited.length ? held : [],
          unlimited: costs.length > 0 && limited.length === 0,
          unheld: held.length !== limited.length || regainUnheld(regain),
          starts: starts !== null && declared.has(starts) ? starts : null,
          bringsUp: effect.bringsUp === undefined ? null : { key: holderKeyOf(source, effect.bringsUp), reference: effect.bringsUp },
          slot: effect.slot ?? null,
          heal:
            effect.heal === undefined
              ? null
              : {
                  dice: effect.heal.dice,
                  flat: effect.heal.plus === undefined ? 0 : valueOf(source, effect.heal.plus),
                  perSlotLevel: effect.heal.perSlotLevel === true,
                },
          creatures: effect.creatures ?? null,
          regain,
          needs: failingWhen(effect.when, state),
          offIn: offIn(source, effect),
          castingAbility: null,
          spellLine: null,
        });
      }
    }
    notedLines.push({ lines, notes: working ? notedOf(source) : [], named: lineNames(source.entry.entry) });
  }
  const placed = sheetLineNotes(notedLines);
  notedLines.forEach(({ lines }, entry) => actions.push(...lines.map((line, index) => ({ ...line, notes: placed[entry]?.[index] ?? [] }))));
  const adeptTypes = all.flatMap(({ effect }) => (effect.kind === 'ignoresResistance' ? [effect.damage] : []));
  // Disciple of Life reaches every spell that restores hit points ("a spell of 1st level or higher"), whatever its class.
  const healBonus = { flat: 0, perLevel: 0 };
  for (const { source, effect } of all) {
    if (effect.kind === 'bonus' && effect.to === 'spellHealing' && whenHolds(effect.when ?? 'always', state)) {
      healBonus.flat += valueOf(source, effect.value);
      healBonus.perLevel += effect.plusSpellLevel === true ? 1 : 0;
    }
  }
  const maxHealDice = all.some(({ effect }) => effect.kind === 'maxHealingDice');
  // A bonus naming its spell lands with each beam or ray (Agonizing Blast: "the damage it deals on a hit"); a school's
  // or the cantrips' with one damage roll (Empowered Evocation: "one damage roll of that spell").
  const lineContext = (entry: LibraryEntryOf<'spell'>, casting: { attack: number; dc: number; ability: Ability }, classId: string | null, castBy: CastBy): SpellLineContext => {
    const target = { slug: slugOf(entry), level: entry.entry.level, school: entry.entry.school, classId };
    const bonus = { each: 0, once: 0 };
    for (const { source, effect } of all) {
      if (effect.kind === 'bonus' && whenHolds(effect.when ?? 'always', state) && spellDamageBonusApplies(effect, source.classId, target)) {
        bonus[effect.spell === undefined ? 'once' : 'each'] += valueOf(source, effect.value);
      }
    }
    const { attack, dc, ability } = casting;
    return {
      attack,
      dc,
      modifier: modifiers[ability],
      characterLevel: level,
      bonus,
      adeptTypes,
      baseLevel: baseCastLevel(entry.entry.level, castBy),
      higherSlots: takesHigherSlots(entry.entry.level, castBy, hasSlots),
      healBonus,
      maxHealDice,
    };
  };
  const hasSlots = slots.some((max) => max > 0) || pact.count > 0;
  // A grant's fixed level wins over the class's slots; a free cast's only holds without them (a tiefling warlock's own
  // hellish rebuke takes the pact slot).
  const castByOf = (classId: string | null, castLevel: number | null, fixedLevel: number | null): CastBy => {
    const casting = resolvedClasses.find((cls) => cls.entry.id === classId)?.spellcasting ?? null;
    if (fixedLevel !== null) {
      return { kind: 'slotless', castLevel: fixedLevel };
    }
    if (casting === null) {
      return { kind: 'slotless', castLevel };
    }
    return casting.factor === 'pact' ? { kind: 'pact', slotLevel: pact.level } : { kind: 'slots' };
  };
  for (const spell of spells) {
    const entry = library.bySlug('spell', spell.slug);
    const type = castingActionType(entry?.entry.castingTime ?? '');
    for (const cast of spell.freeCasts) {
      const numbers = cast.ability === null ? null : castingNumbers(cast.source, cast.classId, cast.ability);
      const context = entry === undefined || numbers === null ? null : lineContext(entry, numbers, cast.classId, { kind: 'slotless', castLevel: cast.castLevel });
      const line = entry === undefined || context === null ? null : spellLineAt(entry.entry, context, context.baseLevel);
      actions.push({
        type,
        name: spell.name,
        source: cast.source,
        costs: [{ resource: cast.resource, amount: 1 }],
        unlimited: false,
        unheld: false,
        starts: null,
        bringsUp: null,
        slot: null,
        heal: null,
        creatures: null,
        regain: null,
        needs: null,
        offIn: null,
        castingAbility: cast.ability,
        spellLine: line === null || isEmptyLine(line) ? null : line,
        notes: [],
      });
    }
  }
  const spellLineContexts = new Map<string, SpellLineContext>();
  // The class whose spellcasting line each context took, null outside a class.
  const lineClasses = new Map<string, string | null>();
  const addLineContext = (spell: Spell, entry: LibraryEntryOf<'spell'>) => {
    const casting = spellCasting(spell, entry);
    if (casting === null) {
      return;
    }
    const held = spells.find((derived) => derived.id === spell.id);
    const castLevel = held?.freeCasts.find((cast) => cast.castLevel !== null)?.castLevel ?? null;
    spellLineContexts.set(spell.id, lineContext(entry, casting, casting.classId, castByOf(casting.classId, castLevel, held?.castLevel ?? null)));
    lineClasses.set(spell.id, casting.classId);
  };
  for (const spell of heldSpells) {
    const entry = spell.libraryRef === null ? undefined : library.get(spell.libraryRef);
    if (entry?.type === 'spell') {
      addLineContext(spell, entry);
    }
  }
  for (const listed of listSpells) {
    const entry = library.get(listed.libraryRef);
    const id = listSpellId(listed.slug);
    if (entry?.type === 'spell' && !spellLineContexts.has(id)) {
      addLineContext(spellFromEntry(entry, id), entry);
    }
  }
  // Cantrips, and spells of 1st level and up while prepared or always prepared: the spells that can be cast now.
  const spellLines = heldSpells
    .flatMap((spell): SpellLine[] => {
      const entry = spell.libraryRef === null ? undefined : library.get(spell.libraryRef);
      const context = spellLineContexts.get(spell.id);
      if (entry?.type !== 'spell' || context === undefined) {
        return [];
      }
      const castBy = resolvedClasses.find((cls) => cls.entry.id === lineClasses.get(spell.id))?.spellcasting ?? null;
      // A class that doesn't prepare casts every spell it knows, whatever the stored Prepared mark says.
      if (spell.level > 0 && !spell.prepared && !spell.alwaysPrepared && castBy?.prepares !== null) {
        return [];
      }
      // Its free-cast row already shows a spell no slot can cast (Infernal Legacy's hellish rebuke, a Mystic Arcanum spell).
      const freeOnly = (spells.find((derived) => derived.id === spell.id)?.freeCasts.length ?? 0) > 0 && !context.higherSlots;
      if (freeOnly) {
        return [];
      }
      const line = spellLineAt(entry.entry, context, context.baseLevel);
      return [
        {
          id: spell.id,
          name: entry.entry.name,
          level: entry.entry.level,
          type: castingActionType(entry.entry.castingTime),
          line: isEmptyLine(line) ? null : line,
          growth: context.higherSlots ? slotGrowth(entry.entry, context) : [],
        },
      ];
    })
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, 'en'));
  // SRD 5.1 and PHB p. 164, Multiclassing, Extra Attack: Extra Attack features from more than one class don't add
  // together, so the largest counts (the fighter's table already gives its 3 and 4 attacks).
  const extraAttacks = Math.max(
    0,
    ...all.flatMap(({ source, effect }) =>
      effect.kind === 'bonus' && effect.to === 'attacksPerAction' && whenHolds(effect.when ?? 'always', state)
        ? [valueOf(source, effect.value)]
        : [],
    ),
  );

  const attackBonuses: AttackBonus[] = [];
  for (const { source, effect } of all) {
    if (
      effect.kind === 'bonus' &&
      (effect.to === 'attack' || effect.to === 'damage') &&
      effect.weapon !== 'thisItem' &&
      whenHolds(effect.when ?? 'always', state)
    ) {
      attackBonuses.push({ to: effect.to, value: valueOf(source, effect.value), weapon: effect.weapon ?? null });
    }
  }
  const featureNotes = sources.flatMap(notesOf);
  const naturalWeapons = all.flatMap(({ source, effect }): EquippedWeapon[] => {
    if (effect.kind !== 'naturalWeapon') {
      return [];
    }
    const { ability, magical } = effect;
    return [
      {
        name: effect.name,
        slug: null,
        weapon: {
          class: 'simple',
          range: 'melee',
          damage: { dice: naturalDice(effect.damage.dice, featureNotes), type: effect.damage.type },
          versatile: null,
          properties: [],
          reach: null,
          bonus: 0,
          base: null,
        },
        natural: {
          from: weaponSourceName(source.entry, library),
          abilities: ability === undefined ? ['str'] : [ability].flat(),
          proficient: effect.proficient ?? true,
          reach: effect.reach ?? null,
          magical: typeof magical === 'number' ? source.level >= magical : (magical ?? false),
          unarmed: effect.unarmed === true,
        },
      },
    ];
  });
  const weapons: EquippedWeapon[] = equippedWeapons(items).map(({ item, data }) => ({
    name: item.name,
    slug: item.libraryRef === null ? null : slugOfId(item.libraryRef.entryId),
    itemId: item.id,
    weapon: data,
    itemBonus: {
      attack: thisItemBonus(all, item, 'attack', { modifiers, bonus, state }),
      damage: thisItemBonus(all, item, 'damage', { modifiers, bonus, state }),
    },
  }));
  const attackLines = attacks({
    weapons: [...weapons, ...naturalWeapons],
    abilityModifiers: modifiers,
    proficiencyBonus: bonus,
    weaponProficiencies: listKeys(proficiencies.weapons),
    bonuses: attackBonuses,
    notes: featureNotes,
  });
  const criticalRange = Math.min(CRITICAL_NATURAL, ...all.flatMap(({ effect }) => (effect.kind === 'criticalRange' ? [effect.min] : [])));
  const criticalDice = all.flatMap(({ source, effect }) => {
    const count = effect.kind === 'criticalDice' ? valueOf(source, effect.count) : 0;
    return count > 0 ? [{ count, source: entrySource(source) }] : [];
  });
  const hitDieMinimum = all.find(({ effect }) => effect.kind === 'hitDieMinimum');

  const stateNameOf = (key: string) => gate.declared.find((declaredState) => declaredState.key === key)?.effect.name ?? key.slice(key.lastIndexOf('#') + 1);
  // Named after the feature or item that gives them, as the companion page names them. A companion bound to a state
  // no entry declares can never come up, so it is left out (warned above).
  const companionGrants: DerivedCompanionGrant[] = ungated.flatMap(({ source, effect }) => {
    if (effect.kind !== 'companion') {
      return [];
    }
    const stateKey = effect.state === undefined ? null : stateKeyOf(source, effect.state);
    if (effect.state !== undefined && stateKey === null) {
      return [];
    }
    return [
      {
        key: `${resourceOwner(source)}#${effect.id}`,
        name: effect.name,
        role: effect.role,
        creatures: effect.creatures,
        source: entrySource(source),
        level: source.level,
        classId: source.classId,
        state: stateKey === null ? null : { key: stateKey, name: stateNameOf(stateKey), active: gate.active.has(stateKey) },
      },
    ];
  });
  // A rule on nothing is skipped; the pack integrity check names it at import.
  const creatureRules: DerivedCreatureRule[] = all.flatMap(({ source, effect }) => {
    if (effect.kind !== 'creatureRule') {
      return [];
    }
    const on = holderKeyOf(source, effect.on);
    return on === null ? [] : [{ on, rule: appliedRule(effect, (value) => valueOf(source, value)), source: entrySource(source) }];
  });

  const benefitsOf = (source: EffectSource, effect: Effect): StateBenefit[] => {
    switch (effect.kind) {
      case 'bonus':
        return [
          {
            kind: 'bonus',
            to: effect.to,
            value: valueOf(source, effect.value),
            weapon: effect.weapon ?? null,
            skill: effect.skill ?? null,
            ability: effect.ability ?? null,
          },
        ];
      case 'speed':
        return [
          {
            kind: 'speed',
            mode: effect.mode,
            set: effect.set === 'walk' ? speed.value : (effect.set ?? null),
            bonus: effect.bonus === undefined ? 0 : valueOf(source, effect.bonus),
          },
        ];
      case 'sense':
        return [{ kind: 'sense', sense: effect.sense, range: effect.range }];
      case 'resistance':
        return [{ kind: 'resistance', damage: effect.damage }];
      case 'immunity':
        return [{ kind: 'immunity', to: effect.to }];
      case 'action':
        return [{ kind: 'action', type: effect.type, name: lineName(effect, source.entry.entry.name) }];
      case 'naturalWeapon':
        return [{ kind: 'naturalWeapon', name: effect.name, dice: naturalDice(effect.damage.dice, featureNotes), type: effect.damage.type }];
      case 'note': {
        const value = effect.perLevel[Math.min(source.level, effect.perLevel.length) - 1];
        return value === undefined ? [] : [{ kind: 'note', label: effect.label, value }];
      }
      case 'advantage':
      case 'disadvantage':
        return [markerOf(effect)];
      default:
        return [];
    }
  };
  // Each option as it would be held, from the declaring entry at its level.
  const pickOf = (source: EffectSource, from: FeatureChoiceFrom, pick: StatePick, key: string): DerivedState['pick'] => {
    const options = listedFeatures(source, from, library).map((option): StateOption => {
      const held: EffectSource = { ...source, entry: option, effects: option.entry.effects, replacedKinds: [], strikable: false };
      return {
        slug: slugOf(option),
        name: optionName(option.entry.name, source.entry.entry.name),
        gives: withoutRepeatedTypes(activeEffects(held).flatMap(({ effect }) => benefitsOf(held, effect))),
      };
    });
    const picked = statePicks.get(key);
    return {
      options,
      picked: options.find((option) => option.slug === picked)?.slug ?? null,
      change: typeof pick.change === 'number' ? source.level >= pick.change : (pick.change ?? false),
    };
  };
  const states: DerivedState[] = gate.declared.map(({ key, source, effect }) => ({
    id: key,
    name: effect.name,
    source: source.source,
    active: gate.active.has(key),
    lasts: stateChanges.get(key) ?? effect.lasts ?? null,
    stop: gate.stops.get(key) ?? null,
    unlessMadeFor: effect.unlessMadeFor === true,
    within: gate.within.get(key) ?? null,
    gives: withoutRepeatedTypes(
      ungated.flatMap(({ source: from, effect: bound }) => {
        const state = stateOf(bound);
        const dropped = bound.kind === 'action' && lineDropped(from, bound);
        return state !== undefined && !dropped && stateKeyOf(from, state) === key ? benefitsOf(from, bound) : [];
      }),
    ),
    pick: effect.pick?.of.type === 'feature' ? pickOf(source, effect.pick.of.from, effect.pick, key) : null,
    form: effect.pick?.of.type === 'creature' ? { creatures: effect.pick.of.creatures, level: source.level, picked: statePicks.get(key) ?? null } : null,
  }));

  // SRD 5.1, Multiclassing: the prerequisites of both the current and the new class must hold.
  if (resolvedClasses.length > 1) {
    for (const cls of resolvedClasses) {
      const { prerequisites } = cls.entry.entry.progression.multiclass;
      const met = prerequisites.length === 0 || prerequisites.some((needed) => needed.every(({ ability, min }) => scores[ability] >= min));
      if (!met) {
        warnings.push({ kind: 'multiclassPrerequisite', className: cls.entry.entry.name });
      }
    }
  }

  const classes = resolvedClasses.map((cls) => {
    const name = cls.entry.entry.name;
    const subclass = cls.subclass?.entry.name ?? null;
    return { name, subclass, level: cls.level, label: classLabel(name, subclass) };
  });
  return {
    abilityScores: scores,
    abilityBreakdown: breakdown,
    proficiencyBonus: bonus,
    level,
    classes,
    classLabels: build.classes.map((buildClass) => {
      const cls = resolvedClasses.find((each) => sameRef(each.build.class, buildClass.class));
      return cls === undefined ? null : classLabel(cls.entry.entry.name, cls.subclass?.entry.name ?? null);
    }),
    classLine: classLine(classes),
    raceLabel: build.race?.label ?? resolved.subraces.at(-1)?.entry.name ?? resolved.race?.entry.name ?? character.race,
    saves,
    deathSave: { bonus: sumOf(deathSaveBonuses), bonuses: deathSaveBonuses },
    checks,
    skills,
    proficiencies,
    maxHitPoints: {
      value: overrides.maxHitPoints ?? maxHp,
      edited: overrides.maxHitPoints !== null,
      parts: hitPointParts(hitPointLevels, modifiers.con),
      bonuses: hitPointBonuses,
    },
    hitDice,
    hitDieMinimumFrom: hitDieMinimum === undefined ? null : entrySource(hitDieMinimum.source),
    armorClass: ac,
    speed,
    speeds,
    initiative,
    senses: [...senses.values()],
    size,
    races,
    passivePerception: {
      value: sumOf(passiveBonuses, passivePerception(skills.perception.bonus)),
      perception: skills.perception.bonus,
      bonuses: passiveBonuses,
    },
    resistances,
    immunities,
    advantages,
    spellSlots: slots,
    pactSlots: pact.count === 0 ? { count: 0, level: 1 } : pact,
    spellcasting,
    classLists,
    spells,
    listSpells,
    preparedFor,
    preparedClasses,
    resources,
    unlimitedResources,
    features,
    attacks: attackLines,
    criticalRange,
    criticalDice,
    spellLineContexts,
    spellLines,
    attacksPerAction: 1 + extraAttacks,
    actions,
    states,
    companionGrants,
    creatureRules,
    choices: [...allChoices.filter(isUnsettled), ...classSpellChoices],
    allChoices,
    swaps: swapRules(
      all.map(({ source, effect }) => ({ effect, entryId: source.entry.id, entryName: source.entry.entry.name, classId: source.classId, take: source.take })),
      allChoices.map((choice) => choice.key),
    ),
    removedProficiencies: removedProficiencies(grants, removed),
    removedFeatures: removedFeatures(resolved.struck),
    lapsedRows: {
      resources: full === null ? new Set() : lostIds(full.resources, resources),
      spells: lapsedSpells,
      states: full === null ? new Set() : lostIds(full.states, states),
    },
    lapsedGrants,
    lapsedSpellGrants: lapsedSpellGrants(full?.spells ?? [], lapsedSpells, resolved.lapsed.map((source) => source.entry)),
    warnings,
  };
}
