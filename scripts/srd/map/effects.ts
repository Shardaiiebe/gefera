import type {
  ActionType,
  AdvantageKind,
  AdvantageOn,
  ArmorClass,
  ChoiceSpec,
  Effect,
  FeatureChoiceFrom,
  Regain,
  Requirement,
  SpellGrant,
  SwapAt,
  Value,
} from '@/domain/effects';
import type { Recovery } from '@/domain/play';
import type { Ability } from '@/rules/abilities';
import type { SkillId } from '@/rules/skills';
import type {
  ApiRef,
  RawBackground,
  RawFeature,
  RawLevel,
  RawProficiency,
  RawProficiencyOption,
  RawRace,
  RawSubclass,
  RawSubrace,
  RawTrait,
} from '../source.ts';

export const SHORT_REST: Recovery = { on: 'shortRest', amount: { kind: 'all' } };
export const LONG_REST: Recovery = { on: 'longRest', amount: { kind: 'all' }, onShortRest: null };
export const DAWN: Recovery = { on: 'dawn', amount: { kind: 'all' } };
export const DAWN_ENTERED: Recovery = { on: 'dawn', amount: { kind: 'entered' } };
export const MANUAL: Recovery = { on: 'manual' };

export const fixed = (value: number): Value => ({ kind: 'fixed', value });

export const perLevel = (values: readonly number[]): Value => ({ kind: 'perLevel', values: [...values] });

export function resource(
  id: string,
  name: string,
  max: Value,
  recovery: Recovery,
  extra: Pick<Extract<Effect, { kind: 'resource' }>, 'pool' | 'recoveryFrom' | 'sharedAs'> = {},
): Effect {
  return { kind: 'resource', id, name, max, recovery, ...extra };
}

export function action(
  type: ActionType,
  extra: {
    name?: string;
    uses?: string;
    amount?: number;
    starts?: string;
    state?: string;
    regain?: Regain;
    heal?: NonNullable<Extract<Effect, { kind: 'action' }>['heal']>;
  } = {},
): Effect {
  return { kind: 'action', type, ...extra };
}

type Marker = Extract<Effect, { kind: AdvantageKind }>;

export function advantage(on: AdvantageOn, extra: Omit<Marker, 'kind' | 'on'> = {}): Effect {
  return { kind: 'advantage', on, ...extra };
}

export function disadvantage(on: AdvantageOn, extra: Omit<Marker, 'kind' | 'on'> = {}): Effect {
  return { kind: 'disadvantage', on, ...extra };
}

export function note(label: string, values: readonly string[]): Effect {
  return { kind: 'note', label, perLevel: [...values] };
}

export function choose(id: string, count: number | Value, of: ChoiceSpec, swap?: SwapAt): Effect {
  return { kind: 'choose', id, count: typeof count === 'number' ? fixed(count) : count, of, ...(swap === undefined ? {} : { swap }) };
}

const ARMOR_PROFICIENCIES: Readonly<Record<string, ArmorClass>> = {
  'light-armor': 'light',
  'medium-armor': 'medium',
  'heavy-armor': 'heavy',
  shields: 'shield',
};

const WEAPON_CLASS_PROFICIENCIES: Readonly<Record<string, string>> = {
  'simple-weapons': 'simple',
  'martial-weapons': 'martial',
};

// A 5e-bits proficiency as a grant: skills, saves and armour by their rules id, weapons and tools by item slug.
export function proficiencyEffect(raw: RawProficiency): Effect {
  const target = raw.reference?.index ?? raw.index;
  switch (raw.type) {
    case 'Skills':
      return { kind: 'proficiency', type: 'skill', skill: target as SkillId };
    case 'Saving Throws':
      return { kind: 'proficiency', type: 'save', ability: target as Ability };
    case 'Armor': {
      const armor = ARMOR_PROFICIENCIES[raw.index];
      if (armor === undefined) {
        throw new Error(`Unknown armour proficiency ${raw.index}.`);
      }
      return { kind: 'proficiency', type: 'armor', armor };
    }
    case 'Weapons':
      return { kind: 'proficiency', type: 'weapon', weapon: WEAPON_CLASS_PROFICIENCIES[raw.index] ?? target };
    default:
      return { kind: 'proficiency', type: 'tool', tool: target };
  }
}

function proficiencyOf(proficiencies: ReadonlyMap<string, RawProficiency>, ref: ApiRef): RawProficiency {
  const found = proficiencies.get(ref.index);
  if (found === undefined) {
    throw new Error(`Unknown proficiency ${ref.index}.`);
  }
  return found;
}

const SKILL_COUNT = 18;

function skillChoice(proficiencies: readonly RawProficiency[]): ChoiceSpec {
  const skills = proficiencies.map((proficiency) => (proficiency.reference?.index ?? proficiency.index) as SkillId);
  return { type: 'skill', from: skills.length === SKILL_COUNT ? 'any' : skills };
}

function proficiencyChoice(proficiencies: readonly RawProficiency[]): ChoiceSpec {
  if (proficiencies.every((proficiency) => proficiency.type === 'Skills')) {
    return skillChoice(proficiencies);
  }
  return { type: 'tool', from: proficiencies.map((proficiency) => proficiency.reference?.index ?? proficiency.index) };
}

// The SRD's racial and background language picks are all "of your choice".
const anyLanguages = (count: number): Effect => choose('languages', count, { type: 'language', from: 'any' });

const languageGrant = (language: string): Effect => ({ kind: 'proficiency', type: 'language', language });

function abilityBonuses(bonuses: RawRace['ability_bonuses']): Effect[] {
  return bonuses.map((bonus) => ({
    kind: 'abilityBonus',
    ability: bonus.ability_score.index as Ability,
    bonus: bonus.bonus,
  }));
}

export function raceEffects(raw: RawRace): Effect[] {
  const options = raw.ability_bonus_options;
  return [
    ...abilityBonuses(raw.ability_bonuses),
    ...(options === undefined
      ? []
      : [
          choose('ability', options.choose, {
            type: 'ability',
            from: options.from.options.map((option) => option.ability_score.index as Ability),
            bonus: 1,
            distinct: true,
          }),
        ]),
    { kind: 'speed', mode: 'walk', set: raw.speed },
    ...raw.languages.map((language) => languageGrant(language.index)),
    ...(raw.language_options === undefined ? [] : [anyLanguages(raw.language_options.choose)]),
  ];
}

export function subraceEffects(raw: RawSubrace): Effect[] {
  return abilityBonuses(raw.ability_bonuses);
}

// Proficiencies, proficiency and language picks, and a pick among the trait's own options (Draconic Ancestry).
export function traitEffects(raw: RawTrait, proficiencies: ReadonlyMap<string, RawProficiency>): Effect[] {
  const effects: Effect[] = (raw.proficiencies ?? []).map((ref) => proficiencyEffect(proficiencyOf(proficiencies, ref)));
  const choices = raw.proficiency_choices;
  if (choices !== undefined) {
    const options = choices.from.options.map((option) => proficiencyOf(proficiencies, option.item));
    effects.push(choose('proficiencies', choices.choose, proficiencyChoice(options)));
  }
  if (raw.language_options !== undefined) {
    effects.push(anyLanguages(raw.language_options.choose));
  }
  const subtraits = raw.trait_specific?.subtrait_options;
  if (subtraits !== undefined) {
    effects.push(choose('option', subtraits.choose, { type: 'feature', from: 'children' }));
  }
  return effects;
}

export function backgroundEffects(
  raw: RawBackground,
  proficiencies: ReadonlyMap<string, RawProficiency>,
  featureSlug: string,
): Effect[] {
  return [
    ...raw.starting_proficiencies.map((ref) => proficiencyEffect(proficiencyOf(proficiencies, ref))),
    ...(raw.language_options === undefined ? [] : [anyLanguages(raw.language_options.choose)]),
    { kind: 'feature', feature: featureSlug },
  ];
}

const slugOfUrl = (url: string): string => url.replace(/^.*\//, '');

export function featureRequirement(raw: RawFeature): Requirement | null {
  const requirement: Requirement = {};
  const features: string[] = [];
  const spells: string[] = [];
  for (const prerequisite of raw.prerequisites) {
    switch (prerequisite.type) {
      case 'level':
        requirement.level = prerequisite.level;
        break;
      case 'feature':
        features.push(slugOfUrl(prerequisite.feature));
        break;
      case 'spell':
        spells.push(slugOfUrl(prerequisite.spell));
        break;
    }
  }
  if (features.length > 0) {
    requirement.features = features;
  }
  if (spells.length > 0) {
    requirement.spells = spells;
  }
  return Object.keys(requirement).length === 0 ? null : requirement;
}

function flatOptions(options: readonly RawProficiencyOption[]): ApiRef[] {
  return options.flatMap((option) => {
    switch (option.option_type) {
      case 'reference':
        return [option.item];
      case 'choice':
        return flatOptions(option.choice.from.options);
      case 'multiple':
        return flatOptions(option.items);
    }
  });
}

const SKILL_PREFIX = 'skill-';

// Bard expertise lists every skill but means the character's own skill proficiencies (SRD 5.1 page 12); the rogue
// also offers thieves' tools (page 39), so its list is kept. Rogue Expertise at 1st nests "two skills" in a choice of
// one option set; the count is the two.
function expertiseChoice(raw: NonNullable<NonNullable<RawFeature['feature_specific']>['expertise_options']>): Effect {
  const refs = [...new Map(flatOptions(raw.from.options).map((ref) => [ref.index, ref])).values()];
  const skills = refs.filter((ref) => ref.index.startsWith(SKILL_PREFIX));
  const nested = raw.from.options[0];
  const count = nested?.option_type === 'choice' ? nested.choice.choose : raw.choose;
  if (skills.length === refs.length && skills.length === SKILL_COUNT) {
    return choose('expertise', count, { type: 'expertise', from: 'proficient' });
  }
  return choose('expertise', count, {
    type: 'expertise',
    from: refs.map((ref) =>
      ref.index.startsWith(SKILL_PREFIX) ? (ref.index.slice(SKILL_PREFIX.length) as SkillId) : { tool: ref.index },
    ),
  });
}

export interface FeatureTree {
  children: (index: string) => readonly string[];
  parent: (index: string) => string | undefined;
}

// Options that are exactly one feature's children are that feature's options, so options other packs add to it are
// offered too: the feature's own children, or another feature's (the Champion's Additional Fighting Style).
function optionsFrom(index: string, options: readonly string[], tree: FeatureTree): FeatureChoiceFrom {
  const [first] = options;
  const parent = first === undefined ? undefined : tree.parent(first);
  const children = parent === undefined ? [] : tree.children(parent);
  if (parent === undefined || options.length !== children.length || !options.every((option) => children.includes(option))) {
    return [...options];
  }
  return parent === index ? 'children' : { childrenOf: parent };
}

// Choices a class feature describes in 5e-bits: subfeature options (fighting styles, metamagic, pact boons, circle
// lands, dragon ancestors), expertise, and the invocations, whose count is the Invocations Known column. A per-level
// option count replaces the subfeature count.
export function featureChoices(
  raw: RawFeature,
  tree: FeatureTree,
  tables: ClassTables,
  optionCounts?: readonly number[],
): Effect[] {
  const specific = raw.feature_specific;
  const effects: Effect[] = [];
  const subfeatures = specific?.subfeature_options;
  if (subfeatures !== undefined) {
    const options = subfeatures.from.options.map((option) => option.item.index);
    effects.push(
      choose('option', optionCounts === undefined ? subfeatures.choose : perLevel(optionCounts), {
        type: 'feature',
        from: optionsFrom(raw.index, options, tree),
      }),
    );
  }
  if (specific?.expertise_options !== undefined) {
    effects.push(expertiseChoice(specific.expertise_options));
  }
  // SRD 5.1 p. 47: "when you gain a level in this class, you can choose one of the invocations you know and replace it".
  if (specific?.invocations !== undefined) {
    effects.push(
      choose(
        'invocations',
        perLevel(tables.numbers(raw.class.index, 'invocations_known')),
        { type: 'feature', from: 'children' },
        'eachLevel',
      ),
    );
  }
  return effects;
}

const LEVEL_INDEX = /-(\d+)$/;

export interface SubclassSpells {
  // The spells or spell list effect for the subclass itself (domain and oath spells, the Fiend's list), or null.
  subclass: Effect | null;
  // Spells effects keyed by the feature slug that unlocks them (the circle lands).
  features: ReadonlyMap<string, Effect>;
}

const spellsEffect = (grants: SpellGrant[]): Effect => ({ kind: 'spells', ability: 'spellcasting', spells: grants });

// Domain, circle and oath spells are always prepared (SRD 5.1 pages 16, 21, 31). The Fiend's spells are "added to the
// warlock spell list for you" (page 50), so they widen the list.
export function subclassSpells(raw: RawSubclass): SubclassSpells {
  const own: SpellGrant[] = [];
  const byFeature = new Map<string, SpellGrant[]>();
  for (const { prerequisites, spell } of raw.spells ?? []) {
    const levelIndex = prerequisites.find((prerequisite) => prerequisite.type === 'level')?.index ?? '';
    const level = Number(LEVEL_INDEX.exec(levelIndex)?.[1]);
    if (!Number.isInteger(level)) {
      throw new Error(`No level for ${spell.index} in ${raw.index}.`);
    }
    const grant: SpellGrant = { spell: spell.index, from: level, prepared: 'always' };
    const feature = prerequisites.find((prerequisite) => prerequisite.type === 'feature')?.index;
    if (feature === undefined) {
      own.push(grant);
    } else {
      byFeature.set(feature, [...(byFeature.get(feature) ?? []), grant]);
    }
  }
  const byLevel = (grants: SpellGrant[]) => [...grants].sort((a, b) => (a.from ?? 0) - (b.from ?? 0));
  if (raw.class.index === 'warlock') {
    return {
      subclass: own.length === 0 ? null : { kind: 'spellList', spells: byLevel(own).map((grant) => grant.spell) },
      features: new Map(),
    };
  }
  return {
    subclass: own.length === 0 ? null : spellsEffect(byLevel(own)),
    features: new Map([...byFeature].map(([feature, grants]) => [feature, spellsEffect(byLevel(grants))])),
  };
}

export interface ClassTables {
  numbers(classIndex: string, column: string): number[];
  dice(classIndex: string, column: string): string[];
}

const LEVELS = 20;

// The per-level class_specific columns of 5e-bits Levels, class rows only, indexed by class level − 1.
export function classTables(levels: readonly RawLevel[]): ClassTables {
  const column = (classIndex: string, key: string): unknown[] => {
    const rows = levels
      .filter((row) => row.class.index === classIndex && row.subclass === undefined)
      .sort((a, b) => a.level - b.level);
    if (rows.length !== LEVELS) {
      throw new Error(`Levels has ${String(rows.length)} rows for ${classIndex}.`);
    }
    return rows.map((row) => {
      const value = row.class_specific?.[key];
      if (value === undefined) {
        throw new Error(`Levels has no ${key} for ${classIndex} ${String(row.level)}.`);
      }
      return value;
    });
  };
  return {
    numbers: (classIndex, key) =>
      column(classIndex, key).map((value) => {
        if (typeof value !== 'number') {
          throw new Error(`Levels ${key} of ${classIndex} is not a number.`);
        }
        return value;
      }),
    dice: (classIndex, key) =>
      column(classIndex, key).map((value) => {
        const dice = value as { dice_count?: unknown; dice_value?: unknown };
        if (typeof dice.dice_count !== 'number' || typeof dice.dice_value !== 'number') {
          throw new Error(`Levels ${key} of ${classIndex} is not dice.`);
        }
        return `${String(dice.dice_count)}d${String(dice.dice_value)}`;
      }),
  };
}
