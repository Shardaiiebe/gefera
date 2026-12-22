import { z } from './zodConfig';
import { ABILITIES, type Ability } from '@/rules/abilities';
import { CONDITIONS } from '@/rules/conditions';
import { SKILL_IDS } from '@/rules/skills';
import { CHARACTER_LIMITS } from './character';
import { COIN_LIMITS, COINS } from './coins';
import {
  CHALLENGE_RATINGS,
  COMPANION_ROLES,
  CREATURE_ACTION_TIMINGS,
  CREATURE_ATTACK_TYPES,
  CREATURE_CONDITIONS,
  CREATURE_HIT_DICE,
  CREATURE_PROFICIENCY_TARGETS,
  CREATURE_RESTS,
  CREATURE_SIZES,
  CREATURE_TERM_KINDS,
  CREATURE_TYPES,
  type CreatureData,
  type CreatureNumber,
  type CreatureTerm,
} from './creature';
import {
  AC_FORMULA_WHEN,
  ACTION_TYPES,
  actionCosts,
  ADVANTAGE_KINDS,
  ADVANTAGE_ON,
  ARMOR_CLASSES,
  BONUS_TARGETS,
  BONUS_WEAPON_SCOPES,
  EFFECT_KINDS,
  effectListsOf,
  EQUIPMENT_CATEGORIES,
  LANGUAGE_CHOICE_KINDS,
  MADE_FOR_WHEN,
  MARTIAL_ARTS_DICE,
  PREPARES,
  SENSES,
  SIZES,
  SLOT_KINDS,
  SPEED_MODES,
  SPELLCASTING_FACTORS,
  STATE_ENDS,
  SWAP_AT,
  SWAP_CANTRIPS,
  WEAPON_CLASSES,
  WEAPON_PROPERTIES,
  WHEN,
  type ClassProgression,
  type Effect,
} from './effects';
import { ITEM_LIMITS } from './inventory';
import { pieceValue } from './libraryCopy';
import {
  CORE_RULE_IDS,
  EDITIONS,
  ENTRY_KEYS,
  ENTRY_TYPES,
  entryTextLength,
  FEATURE_OWNER_TYPES,
  FOCUS_KINDS,
  HOMEBREW_EDITION,
  isEntryIdOf,
  isHomebrewPackId,
  ITEM_CATEGORIES,
  LANGUAGE_KINDS,
  MAGIC_ITEM_KINDS,
  PACK_FORMAT,
  PACK_FORMAT_VERSION,
  PACK_ID_PATTERN,
  PACK_LIMITS,
  packIdOf,
  RARITIES,
  SLUG_PATTERN,
  SPELL_ATTACKS,
  SPELL_COUNT_NOUNS,
  SPELL_DICE_PATTERN,
  SPELL_HEAL_KINDS,
  SPELL_SAVE_SUCCESS,
  SPELL_SCHOOLS,
  SUBRACE_PARENT_TYPES,
  TOOL_CATEGORIES,
  utf8ByteLength,
  type EntryType,
  type FocusKind,
  type HomebrewEntry,
  type HomebrewPack,
  type PackEntries,
  type PackFile,
  type SpellEntry,
  type TextBlock,
} from './pack';
import { liftSpellHit, upgradeLibraryEntryV1, upgradePackV1, upgradePackV2 } from './packUpgrade';
import { HIT_DICE, PLAY_LIMITS, SPELL_LEVELS } from './play';
import { ranged, recoverySchema, timestamp, unique } from './schemaParts';

const ENTRY_ID_MAX_LENGTH = 200;
const PAGE = { min: 1, max: 9_999 };
export const FEATURE_LEVEL = { min: 1, max: 20 } as const;
// The numbers of effects, which the homebrew effect forms check before the schema does.
export const EFFECT_LIMITS = {
  value: { min: 0, max: 999 },
  plus: { min: -10, max: 20 },
  valueMin: { min: 0, max: 20 },
  levelTimes: { min: 1, max: 20 },
  proficiencyTimes: { min: 1, max: 5 },
  abilityBonus: { min: -10, max: 10 },
  senseRange: { min: 1, max: 1_000 },
  criticalRange: { min: 2, max: 19 },
} as const;
const VALUE_NUMBER = EFFECT_LIMITS.value;
export const REQUIREMENT_LISTS_MAX = 10;
export const ACTION_COSTS_MAX = 5;
export const REGAIN_COUNT = { min: 1, max: SPELL_LEVELS };
export const ROLLED_DIE = { min: 2, max: SPELL_LEVELS };
export const LINE_SLOT = { min: 1, max: SPELL_LEVELS };
const CRITICAL_RANGE = EFFECT_LIMITS.criticalRange;
const LEVELS = 20;
// "#id" names a resource or state of the same entry, "<slug>#id" one of another entry.
const USES_PATTERN = /^([a-z0-9][a-z0-9-]{0,99})?#[a-z0-9][a-z0-9-]{0,99}$/;
// "<slug>#<id>" of another entry: the choice whose picks a swap effect lets the holder replace, or the state a state
// change changes.
const OTHER_ENTRY_PATTERN = /^[a-z0-9][a-z0-9-]{0,99}#[a-z0-9][a-z0-9-]{0,99}$/;
export const DICE_PATTERN = /^[1-9]\d?(d(4|6|8|10|12|20|100))?$/;
// The numbers the weapon or armour of an entry or an item holds.
export const GEAR_LIMITS = {
  feet: { min: 0, max: 1_000 },
  armorClassBase: { min: 0, max: 30 },
  magicBonus: { min: 0, max: 5 },
  maxDex: { min: 0, max: 10 },
} as const;
const FEET = GEAR_LIMITS.feet;
const ARMOR_CLASS_BASE = GEAR_LIMITS.armorClassBase;
const MAGIC_BONUS = GEAR_LIMITS.magicBonus;
// The numbers of a creature's stat block. With terms from the owner a number's base may be 0.
export const CREATURE_LIMITS = {
  armorClass: GEAR_LIMITS.armorClassBase,
  hitPoints: { min: 1, max: 999 },
  hitDice: { min: 1, max: 99 },
  bonus: { min: -10, max: 30 },
  damageBonus: { min: -10, max: 99 },
  passivePerception: { min: 1, max: 40 },
  proficiencyBonus: { min: 2, max: 9 },
  termTimes: { min: 1, max: 10 },
  spellLevelAbove: { min: 0, max: 9 },
  reach: { min: 0, max: GEAR_LIMITS.feet.max },
  range: { min: 5, max: GEAR_LIMITS.feet.max },
  speed: { min: 5, max: GEAR_LIMITS.feet.max },
  uses: { min: 1, max: 20 },
  recharge: { min: 2, max: 6 },
  attacksPerAction: { min: 2, max: 5 },
} as const;
// "2d4": a creature's damage dice, its flat part apart.
export const CREATURE_DICE_PATTERN = /^[1-9]\d?d(4|6|8|10|12|20)$/;

const plain = (maxLength: number) =>
  z
    .string()
    .max(maxLength)
    .refine((value) => value === value.trim() && !/\p{Cc}/u.test(value));
const required = (maxLength: number) => plain(maxLength).min(1);
const lines = (maxLength: number) =>
  z
    .string()
    .min(1)
    .max(maxLength)
    .refine((value) =>
      value.split('\n').every((line) => line !== '' && line === line.trim() && !/\p{Cc}/u.test(line)),
    );
const slug = z.string().regex(SLUG_PATTERN);
const packId = z.string().regex(PACK_ID_PATTERN);
const url = required(PACK_LIMITS.urlMaxLength).regex(/^https?:\/\/\S+$/);
const weight = ranged(ITEM_LIMITS.weightHundredths).nullable();
const value = z.strictObject({ amount: ranged(ITEM_LIMITS.valueAmount), coin: z.enum(COINS) }).nullable();
const references = z.array(slug).max(PACK_LIMITS.referencesMax).refine(unique);

const cells = z.array(plain(PACK_LIMITS.tableCellMaxLength)).min(1).max(PACK_LIMITS.tableColumnsMax);

const textBlock = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('paragraph'),
    lead: required(PACK_LIMITS.leadMaxLength).nullable(),
    text: lines(PACK_LIMITS.paragraphMaxLength),
  }),
  z.strictObject({
    kind: z.literal('list'),
    items: z.array(required(PACK_LIMITS.listItemMaxLength)).min(1).max(PACK_LIMITS.listItemsMax),
  }),
  z
    .strictObject({
      kind: z.literal('table'),
      caption: required(PACK_LIMITS.textMaxLength).nullable(),
      header: cells,
      rows: z.array(cells).max(PACK_LIMITS.tableRowsMax),
    })
    .refine((table) => table.rows.every((row) => row.length === table.header.length)),
]);

const text = z.array(textBlock).max(PACK_LIMITS.blocksMax);

const withinTextLimit = (entry: { text: readonly TextBlock[] }) => entryTextLength(entry.text) <= PACK_LIMITS.entryTextMax;

export const optionalRuleIdSchema = required(ENTRY_ID_MAX_LENGTH).refine((id) => {
  const end = id.indexOf(':');
  return end > 0 && PACK_ID_PATTERN.test(id.slice(0, end)) && isEntryIdOf(id, id.slice(0, end), 'rule');
});

const entryFields = {
  id: required(ENTRY_ID_MAX_LENGTH),
  name: required(PACK_LIMITS.nameMaxLength),
  edition: z.enum(EDITIONS),
  source: z.strictObject({ book: required(PACK_LIMITS.nameMaxLength), page: ranged(PAGE).nullable() }),
  facts: z
    .array(
      z.strictObject({
        label: required(PACK_LIMITS.factLabelMaxLength),
        value: required(PACK_LIMITS.factValueMaxLength),
      }),
    )
    .max(PACK_LIMITS.factsMax),
  text,
  rule: optionalRuleIdSchema.nullable().default(null),
};

const ability = z.enum(ABILITIES);
const skill = z.enum(SKILL_IDS);
const slugOrText = required(PACK_LIMITS.nameMaxLength);
const from = ranged(FEATURE_LEVEL).exactOptional();
const optionsOf = <T extends z.ZodType<string>>(option: T) =>
  z.array(option).min(1).max(PACK_LIMITS.choiceOptionsMax).refine(unique);
const levelTable = <T extends z.ZodType>(cell: T) => z.array(cell).min(1).max(LEVELS);
const abilityMinimum = z.strictObject({ ability, min: ranged(CHARACTER_LIMITS.abilityScore) });

const valueSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('fixed'), value: ranged(VALUE_NUMBER) }),
  z.strictObject({ kind: z.literal('perLevel'), values: levelTable(ranged(VALUE_NUMBER)) }),
  z.strictObject({
    kind: z.literal('abilityModifier'),
    ability,
    plus: ranged(EFFECT_LIMITS.plus).exactOptional(),
    min: ranged(EFFECT_LIMITS.valueMin).exactOptional(),
  }),
  z.strictObject({
    kind: z.literal('level'),
    times: ranged(EFFECT_LIMITS.levelTimes).exactOptional(),
    divide: z.union([z.literal(1), z.literal(2), z.literal(3)]).exactOptional(),
    round: z.enum(['down', 'up']).exactOptional(),
    min: ranged(EFFECT_LIMITS.valueMin).exactOptional(),
  }),
  z.strictObject({
    kind: z.literal('proficiencyBonus'),
    times: ranged(EFFECT_LIMITS.proficiencyTimes).exactOptional(),
    divide: z.union([z.literal(1), z.literal(2)]).exactOptional(),
    round: z.enum(['down', 'up']).exactOptional(),
  }),
]);

export const SLOT_LEVEL = { min: 1, max: PLAY_LIMITS.spellLevel.max };

const freeCastsSchema = z.strictObject({
  max: valueSchema,
  recovery: recoverySchema,
  castLevel: ranged(SLOT_LEVEL).exactOptional(),
});

const featureChoiceFrom = z.union([optionsOf(slug), z.literal('children'), z.strictObject({ childrenOf: slug })]);

const creatureFilterFields = {
  types: z.array(z.enum(CREATURE_TYPES)).min(1).max(CREATURE_TYPES.length).refine(unique).exactOptional(),
  slugs: optionsOf(slug).exactOptional(),
  maxChallenge: levelTable(z.enum(CHALLENGE_RATINGS)).exactOptional(),
  maxSize: z.enum(CREATURE_SIZES).exactOptional(),
  flyFrom: ranged(FEATURE_LEVEL).exactOptional(),
  swimFrom: ranged(FEATURE_LEVEL).exactOptional(),
  swarms: z.literal(false).exactOptional(),
};

const creatureFilterSchema = z
  .strictObject(creatureFilterFields)
  .refine((filter) => filter.types !== undefined || filter.slugs !== undefined);

const creatureRuleShapes = {
  proficiencyBonus: { to: z.array(z.enum(CREATURE_PROFICIENCY_TARGETS)).min(1).max(CREATURE_PROFICIENCY_TARGETS.length).refine(unique) },
  minHitPoints: { value: valueSchema },
  minScore: { ability, value: ranged(CHARACTER_LIMITS.abilityScore) },
  magicalAttacks: {},
  attacksPerAction: { count: ranged(CREATURE_LIMITS.attacksPerAction) },
  noAttacks: {},
  types: { types: z.array(z.enum(CREATURE_TYPES)).min(1).max(CREATURE_TYPES.length).refine(unique) },
  widen: { creatures: z.strictObject(creatureFilterFields).refine((filter) => Object.keys(filter).length > 0) },
  canCast: {},
  reactionAttack: {},
};

// Each rule with `shape` added: the effect's kind, target and level, or nothing on a spell's summons.
const creatureRulesWith = <S extends z.ZodRawShape>(shape: S) => {
  const ruleOf = <R extends keyof typeof creatureRuleShapes>(rule: R) =>
    z.strictObject({ ...shape, rule: z.literal(rule), ...creatureRuleShapes[rule] });
  return z.discriminatedUnion('rule', [
    ruleOf('proficiencyBonus'),
    ruleOf('minHitPoints'),
    ruleOf('minScore'),
    ruleOf('magicalAttacks'),
    ruleOf('attacksPerAction'),
    ruleOf('noAttacks'),
    ruleOf('types'),
    ruleOf('widen'),
    ruleOf('canCast'),
    ruleOf('reactionAttack'),
  ]);
};

const creatureRuleSchema = creatureRulesWith({ kind: z.literal('creatureRule'), on: z.string().regex(USES_PATTERN), from });

const summonsSchema = z.strictObject({
  id: slug,
  role: z.enum(COMPANION_ROLES),
  creatures: creatureFilterSchema,
  rules: z.array(creatureRulesWith({})).min(1).max(PACK_LIMITS.creatureRulesMax).exactOptional(),
});

const choiceSpecSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('skill'), from: z.union([optionsOf(skill), z.literal('any')]) }),
  z.strictObject({
    type: z.literal('expertise'),
    from: z.union([
      z.literal('proficient'),
      z
        .array(z.union([skill, z.strictObject({ tool: slugOrText })]))
        .min(1)
        .max(PACK_LIMITS.choiceOptionsMax),
    ]),
  }),
  z.strictObject({
    type: z.literal('tool'),
    from: z.union([optionsOf(slugOrText), z.strictObject({ category: z.enum(TOOL_CATEGORIES) })]),
  }),
  z.strictObject({
    type: z.literal('language'),
    from: z.union([optionsOf(slug), z.literal('any'), z.strictObject({ kind: z.enum(LANGUAGE_CHOICE_KINDS) })]),
  }),
  z.strictObject({ type: z.literal('weapon'), from: z.union([optionsOf(slugOrText), z.enum(WEAPON_CLASSES)]) }),
  z.strictObject({
    type: z.literal('ability'),
    from: z.union([optionsOf(ability), z.literal('any')]),
    bonus: z.union([z.literal(1), z.literal(2)]),
    distinct: z.boolean(),
  }),
  z.strictObject({ type: z.literal('feature'), from: featureChoiceFrom }),
  z.strictObject({ type: z.literal('feat'), from: z.union([optionsOf(slug), z.literal('any')]) }),
  z.strictObject({ type: z.literal('size'), from: optionsOf(z.enum(SIZES)) }),
  z.strictObject({
    type: z.literal('spell'),
    from: z.union([
      z
        .strictObject({
          list: slug.exactOptional(),
          minLevel: ranged(PLAY_LIMITS.spellLevel).exactOptional(),
          maxLevel: ranged(PLAY_LIMITS.spellLevel),
          school: optionsOf(z.enum(SPELL_SCHOOLS)).exactOptional(),
          ritual: z.boolean().exactOptional(),
        })
        .refine((spells) => spells.minLevel === undefined || spells.minLevel <= spells.maxLevel),
      optionsOf(slug),
    ]),
    prepared: z.literal('known'),
    ability: z.union([ability, z.literal('spellcasting')]),
    freeCasts: freeCastsSchema.exactOptional(),
  }),
]);

const proficiencyEffect = z.discriminatedUnion('type', [
  z.strictObject({
    kind: z.literal('proficiency'),
    type: z.literal('skill'),
    skill,
    level: z.enum(['proficient', 'expertise']).exactOptional(),
    from,
  }),
  z.strictObject({ kind: z.literal('proficiency'), type: z.literal('save'), ability, from }),
  z.strictObject({ kind: z.literal('proficiency'), type: z.literal('tool'), tool: slugOrText, from }),
  z.strictObject({ kind: z.literal('proficiency'), type: z.literal('language'), language: slug, from }),
  z.strictObject({ kind: z.literal('proficiency'), type: z.literal('armor'), armor: slugOrText, from }),
  z.strictObject({ kind: z.literal('proficiency'), type: z.literal('weapon'), weapon: slugOrText, from }),
]);

const when = z.enum(WHEN).exactOptional();
// Proficiency means nothing for a line or a state, so `notProficient` would never hold, and `conscious` always would.
const lineWhen = z.enum(WHEN).exclude(['notProficient', 'conscious']).exactOptional();
const state = z.string().regex(USES_PATTERN).exactOptional();

const resourceReference = z.string().regex(USES_PATTERN);
const slotKind = z.enum(SLOT_KINDS).exactOptional();
const perSlotLevel = z.array(ranged(PLAY_LIMITS.resourceMax)).min(1).max(SPELL_LEVELS);
const afterShortRest = z.literal(true).exactOptional();

const regainSchema = z.discriminatedUnion('kind', [
  z
    .strictObject({
      kind: z.literal('slots'),
      of: slotKind,
      all: z.literal(true).exactOptional(),
      count: ranged(REGAIN_COUNT).exactOptional(),
      levels: valueSchema.exactOptional(),
      maxLevel: z
        .union([valueSchema, z.strictObject({ kind: z.literal('rolled'), die: ranged(ROLLED_DIE) })])
        .exactOptional(),
      price: z.strictObject({ resource: resourceReference, perLevel: perSlotLevel }).exactOptional(),
      optional: z.literal(true).exactOptional(),
      afterShortRest,
    })
    .refine((slots) =>
      slots.all === undefined
        ? slots.count !== undefined || slots.levels !== undefined
        : [slots.count, slots.levels, slots.maxLevel, slots.price, slots.optional].every((part) => part === undefined),
    )
    // A bought slot past the maximum is only a Spellcasting slot.
    .refine((slots) => slots.price === undefined || slots.of !== 'pact'),
  z
    .strictObject({
      kind: z.literal('resource'),
      resource: resourceReference,
      amount: z.union([ranged(PLAY_LIMITS.resourceMax), z.literal('all')]).exactOptional(),
      onInitiative: z.literal('noneLeft').exactOptional(),
      afterShortRest,
    })
    .refine((resource) => resource.onInitiative === undefined || resource.afterShortRest === undefined),
  z.strictObject({
    kind: z.literal('fromSlot'),
    of: slotKind,
    resource: resourceReference,
    perLevel: perSlotLevel.exactOptional(),
    afterShortRest,
  }),
]);

export const effectSchema = z.discriminatedUnion('kind', [
  proficiencyEffect,
  z.strictObject({
    kind: z.literal('choose'),
    id: slug,
    count: valueSchema,
    of: choiceSpecSchema,
    swap: z.enum(SWAP_AT).exactOptional(),
    from,
  }),
  z.strictObject({
    kind: z.literal('abilityBonus'),
    ability,
    bonus: ranged(EFFECT_LIMITS.abilityBonus).refine((bonus) => bonus !== 0),
    max: ranged(CHARACTER_LIMITS.abilityScore).exactOptional(),
    from,
  }),
  z.strictObject({
    kind: z.literal('abilityMinimum'),
    ability,
    value: ranged(CHARACTER_LIMITS.abilityScore),
    from,
  }),
  z
    .strictObject({
      kind: z.literal('speed'),
      mode: z.enum(SPEED_MODES),
      set: z.union([ranged(FEET), z.literal('walk')]).exactOptional(),
      bonus: valueSchema.exactOptional(),
      when,
      state,
      from,
    })
    .refine((speed) => speed.set !== undefined || speed.bonus !== undefined)
    .refine((speed) => speed.set !== 'walk' || speed.mode !== 'walk')
    .refine((speed) => speed.when === undefined || speed.set === undefined),
  z.strictObject({
    kind: z.literal('sense'),
    sense: z.enum(SENSES),
    range: ranged(EFFECT_LIMITS.senseRange),
    bonus: ranged(EFFECT_LIMITS.senseRange).exactOptional(),
    state,
    from,
  }),
  z.strictObject({
    kind: z.literal('resource'),
    id: slug,
    name: required(PACK_LIMITS.nameMaxLength),
    max: valueSchema,
    recovery: recoverySchema,
    pool: z.boolean().exactOptional(),
    recoveryFrom: levelTable(z.strictObject({ level: ranged(FEATURE_LEVEL), recovery: recoverySchema })).exactOptional(),
    sharedAs: slug.exactOptional(),
    from,
  }),
  z
    .strictObject({
      kind: z.literal('state'),
      id: slug,
      name: required(PACK_LIMITS.nameMaxLength),
      pick: z
        .strictObject({
          id: slug,
          of: z.discriminatedUnion('type', [
            z.strictObject({ type: z.literal('feature'), from: featureChoiceFrom }),
            z.strictObject({ type: z.literal('creature'), creatures: creatureFilterSchema }),
          ]),
          change: z.union([z.literal(true), ranged(FEATURE_LEVEL)]).exactOptional(),
        })
        .exactOptional(),
      within: z.string().regex(USES_PATTERN).exactOptional(),
      lasts: required(PACK_LIMITS.nameMaxLength).exactOptional(),
      when: lineWhen,
      unlessMadeFor: z.literal(true).exactOptional(),
      endsOn: z.array(z.enum(STATE_ENDS)).min(1).max(STATE_ENDS.length).refine(unique).exactOptional(),
      from,
    })
    .refine((declared) => declared.within !== `#${declared.id}`)
    .refine((declared) => declared.unlessMadeFor === undefined || MADE_FOR_WHEN.some((value) => value === declared.when)),
  z.strictObject({
    kind: z.literal('spells'),
    ability: z.union([ability, z.literal('spellcasting')]),
    spells: z
      .array(
        z
          .strictObject({
            spell: slug,
            from,
            prepared: z.enum(['always', 'known']),
            freeCasts: freeCastsSchema.exactOptional(),
            castLevel: ranged(SLOT_LEVEL).exactOptional(),
          })
          // A grant's own cast level is cast at will, which free casts replace.
          .refine((grant) => grant.castLevel === undefined || grant.freeCasts === undefined),
      )
      .min(1)
      .max(PACK_LIMITS.spellsPerEffectMax)
      .refine((grants) => unique(grants.map((grant) => grant.spell))),
    from,
  }),
  z
    .strictObject({
      kind: z.literal('spellList'),
      spells: z.array(slug).min(1).max(PACK_LIMITS.spellListMax).refine(unique).exactOptional(),
      lists: optionsOf(slug).exactOptional(),
      from,
    })
    .refine((list) => list.spells !== undefined || list.lists !== undefined),
  z.strictObject({ kind: z.literal('feature'), feature: slug, from }),
  z.strictObject({
    kind: z.literal('armorClass'),
    base: ranged(ARMOR_CLASS_BASE),
    add: z.array(ability).max(ABILITIES.length).refine(unique),
    shield: z.boolean(),
    when: z.enum(AC_FORMULA_WHEN),
    from,
  }),
  z
    .strictObject({
      kind: z.literal('bonus'),
      to: z.enum(BONUS_TARGETS),
      value: valueSchema,
      when,
      weapon: z.enum(BONUS_WEAPON_SCOPES).exactOptional(),
      skill: skill.exactOptional(),
      ability: ability.exactOptional(),
      spell: slug.exactOptional(),
      school: z.enum(SPELL_SCHOOLS).exactOptional(),
      plusSpellLevel: z.literal(true).exactOptional(),
      state,
      from,
    })
    .refine((bonus) =>
      bonus.to === 'spellDamage'
        ? (bonus.spell === undefined) !== (bonus.school === undefined)
        : bonus.spell === undefined && bonus.school === undefined,
    )
    .refine(
      (bonus) =>
        (bonus.to !== 'spellDamage' && bonus.to !== 'cantripDamage' && bonus.to !== 'spellHealing') ||
        (bonus.weapon === undefined && bonus.skill === undefined && bonus.ability === undefined),
    )
    .refine((bonus) => bonus.plusSpellLevel === undefined || bonus.to === 'spellHealing')
    .refine((bonus) => bonus.state === undefined || bonus.to !== 'spellHealing'),
  z
    .strictObject({
      kind: z.literal('action'),
      type: z.enum(ACTION_TYPES),
      name: required(PACK_LIMITS.nameMaxLength).exactOptional(),
      uses: z.string().regex(USES_PATTERN).exactOptional(),
      amount: ranged(PLAY_LIMITS.resourceMax).exactOptional(),
      costs: z
        .array(z.strictObject({ resource: z.string().regex(USES_PATTERN), amount: ranged(PLAY_LIMITS.resourceMax).exactOptional() }))
        .min(2)
        .max(ACTION_COSTS_MAX)
        .refine((costs) => unique(costs.map((cost) => cost.resource)))
        .exactOptional(),
      starts: z.string().regex(USES_PATTERN).exactOptional(),
      when: lineWhen,
      regain: regainSchema.exactOptional(),
      creatures: creatureFilterSchema.exactOptional(),
      bringsUp: z.string().regex(USES_PATTERN).exactOptional(),
      slot: ranged(LINE_SLOT).exactOptional(),
      heal: z
        .strictObject({
          dice: z.string().regex(CREATURE_DICE_PATTERN),
          plus: valueSchema.exactOptional(),
          perSlotLevel: z.literal(true).exactOptional(),
        })
        .exactOptional(),
      state,
      unlessState: state,
      from,
    })
    .refine((action) => action.costs === undefined || (action.uses === undefined && action.amount === undefined))
    .refine((action) => action.creatures === undefined || action.starts !== undefined)
    .refine((action) => action.bringsUp === undefined || [action.starts, action.regain, action.creatures].every((part) => part === undefined))
    .refine((action) => action.slot === undefined || (action.regain === undefined && action.starts === undefined))
    .refine((action) => action.starts === undefined || action.starts !== action.state)
    .refine((action) => action.unlessState === undefined || (action.unlessState !== action.state && action.unlessState !== action.starts))
    .refine((action) => action.regain === undefined || action.starts === undefined)
    .refine((action) => action.heal?.perSlotLevel === undefined || action.slot !== undefined)
    .refine((action) => action.heal === undefined || [action.regain, action.bringsUp, action.starts].every((part) => part === undefined))
    .refine((action) => action.heal === undefined || action.slot !== undefined || actionCosts(action).length > 0)
    .refine((action) => {
      const { regain } = action;
      return regain?.kind !== 'resource' || actionCosts(action).every((cost) => cost.resource !== regain.resource);
    })
    // An initiative roll gives the uses back for free, so the line spends nothing and is no action of its own.
    .refine(
      (action) =>
        action.regain?.kind !== 'resource' ||
        action.regain.onInitiative === undefined ||
        (action.type === 'free' && [action.uses, action.amount, action.costs].every((part) => part === undefined)),
    ),
  z.strictObject({ kind: z.literal('resistance'), damage: required(PACK_LIMITS.nameMaxLength), when, state, from }),
  z.strictObject({
    kind: z.literal('ignoresResistance'),
    damage: required(PACK_LIMITS.nameMaxLength),
    on: z.literal('spells'),
    from,
  }),
  z.strictObject({ kind: z.literal('maxHealingDice'), from }),
  z.strictObject({ kind: z.literal('quietArmor'), category: z.enum(ARMOR_CLASSES).exclude(['shield']), from }),
  z.strictObject({ kind: z.literal('criticalRange'), min: ranged(CRITICAL_RANGE), from }),
  z.strictObject({ kind: z.literal('criticalDice'), count: valueSchema, from }),
  z.strictObject({ kind: z.literal('hitDieMinimum'), from }),
  z.strictObject({ kind: z.literal('immunity'), to: required(PACK_LIMITS.nameMaxLength), when, state, from }),
  z
    .strictObject({
      kind: z.enum(ADVANTAGE_KINDS),
      on: z.enum(ADVANTAGE_ON),
      ability: ability.exactOptional(),
      skill: skill.exactOptional(),
      weapon: z.enum(BONUS_WEAPON_SCOPES).exactOptional(),
      against: required(PACK_LIMITS.shortTextMaxLength).exactOptional(),
      when: lineWhen,
      state,
      from,
    })
    // A part fits only one kind of roll, so at most one of them is given.
    .refine((marker) => marker.weapon === undefined || marker.on === 'attack')
    .refine((marker) => (marker.skill !== undefined) === (marker.on === 'skill'))
    .refine((marker) => marker.ability === undefined || marker.on === 'save' || marker.on === 'check'),
  z.strictObject({
    kind: z.literal('swap'),
    of: z.union([z.string().regex(OTHER_ENTRY_PATTERN), z.literal(SWAP_CANTRIPS)]),
    at: z.enum(SWAP_AT),
    group: slug.exactOptional(),
    from,
  })
    .refine((swap) => swap.of !== SWAP_CANTRIPS || swap.at !== 'anyTime'),
  z.strictObject({
    kind: z.literal('note'),
    label: required(PACK_LIMITS.nameMaxLength),
    perLevel: levelTable(required(PACK_LIMITS.shortTextMaxLength)),
    line: required(PACK_LIMITS.nameMaxLength).exactOptional(),
    state,
    from,
  }),
  z.strictObject({
    kind: z.literal('stateChange'),
    of: z.string().regex(OTHER_ENTRY_PATTERN),
    lasts: required(PACK_LIMITS.nameMaxLength),
    drops: z.array(required(PACK_LIMITS.nameMaxLength)).min(1).max(PACK_LIMITS.effectsMax).refine(unique).exactOptional(),
    from,
  }),
  z.strictObject({
    kind: z.literal('naturalWeapon'),
    name: required(PACK_LIMITS.nameMaxLength),
    damage: z.strictObject({
      dice: z.union([z.string().regex(DICE_PATTERN), z.literal(MARTIAL_ARTS_DICE)]),
      type: required(PACK_LIMITS.shortTextMaxLength),
    }),
    ability: z.union([ability, z.array(ability).min(2).max(ABILITIES.length).refine(unique)]).exactOptional(),
    reach: ranged({ min: 5, max: FEET.max }).exactOptional(),
    proficient: z.boolean().exactOptional(),
    magical: z.union([z.boolean(), ranged(FEATURE_LEVEL)]).exactOptional(),
    unarmed: z.literal(true).exactOptional(),
    state,
    from,
  }),
  z.strictObject({
    kind: z.literal('companion'),
    id: slug,
    name: required(PACK_LIMITS.nameMaxLength),
    role: z.enum(COMPANION_ROLES),
    creatures: creatureFilterSchema,
    state,
    from,
  }),
  creatureRuleSchema,
]);

const effects = z.array(effectSchema).max(PACK_LIMITS.effectsMax);

// A choice, a resource, a state or a companion is stored under its entry id and its own id, so those ids are unique per
// entry. A creature rule names a companion or a form the way a state is named, so those two share their ids.
function effectIdsUnique(entry: { effects: readonly Effect[]; progression?: ClassProgression }): boolean {
  const ids = (kind: 'choose' | 'resource' | 'state' | 'companion') =>
    effectListsOf(entry).flatMap((list) => list.flatMap((effect) => (effect.kind === kind ? [effect.id] : [])));
  return unique(ids('choose')) && unique(ids('resource')) && unique([...ids('state'), ...ids('companion')]);
}

// Each copy of a magic item keeps its own uses, so none of its resources is shared.
export const noSharedResource = (entry: { effects: readonly Effect[] }) =>
  entry.effects.every((effect) => effect.kind !== 'resource' || effect.sharedAs === undefined);

const withEffects = { effects: effects.default([]) };
const withoutEffects = { effects: effects.max(0).default([]) };

const requirementSchema = z
  .strictObject({
    level: ranged(FEATURE_LEVEL).exactOptional(),
    features: z.array(slug).min(1).max(REQUIREMENT_LISTS_MAX).refine(unique).exactOptional(),
    spells: z.array(slug).min(1).max(REQUIREMENT_LISTS_MAX).refine(unique).exactOptional(),
    abilities: z.array(abilityMinimum).min(1).max(ABILITIES.length).exactOptional(),
    anyAbility: z.array(abilityMinimum).min(2).max(ABILITIES.length).exactOptional(),
    armor: z.enum(ARMOR_CLASSES).exactOptional(),
    spellcaster: z.literal(true).exactOptional(),
    origin: z
      .strictObject({
        races: z.array(slug).min(1).max(REQUIREMENT_LISTS_MAX).refine(unique).exactOptional(),
        sizes: z.array(z.enum(SIZES)).min(1).max(SIZES.length).refine(unique).exactOptional(),
      })
      .refine((origin) => Object.keys(origin).length > 0)
      .exactOptional(),
    text: required(PACK_LIMITS.textMaxLength).exactOptional(),
  })
  .refine((requirement) => Object.keys(requirement).length > 0);

const replacedFeatures = z.array(slugOrText).min(1).max(REQUIREMENT_LISTS_MAX).refine(unique);
const replaces = { replaces: replacedFeatures.exactOptional() };
const subraceReplaces = {
  replaces: z
    .strictObject({
      effects: z.array(z.enum(EFFECT_KINDS)).min(1).max(EFFECT_KINDS.length).refine(unique).exactOptional(),
      features: replacedFeatures.exactOptional(),
    })
    .refine((replaced) => Object.keys(replaced).length > 0)
    .exactOptional(),
};

const knownCount = z.int().min(0).max(99);
const knownTable = z.array(knownCount).length(LEVELS);
const ascending = (values: readonly number[]) => values.every((value, index) => index === 0 || value > (values[index - 1] ?? 0));

const spellcastingSchema = z
  .strictObject({
    ability,
    factor: z.enum(SPELLCASTING_FACTORS),
    startsAt: ranged(FEATURE_LEVEL),
    list: slug,
    cantripsKnown: knownTable.nullable(),
    spellsKnown: knownTable.nullable(),
    prepares: z.enum(PREPARES).nullable(),
    ritual: z.boolean(),
    focus: required(PACK_LIMITS.shortTextMaxLength).nullable(),
    book: z.strictObject({ start: knownCount, perLevel: knownCount }).exactOptional(),
    schools: z
      .strictObject({
        only: z.array(z.enum(SPELL_SCHOOLS)).min(1).max(SPELL_SCHOOLS.length).refine(unique),
        anyAt: z.array(ranged(FEATURE_LEVEL)).max(LEVELS).refine(ascending),
      })
      .exactOptional(),
  })
  .refine((casting) => casting.book === undefined || casting.spellsKnown === null);

const quantity = ranged(ITEM_LIMITS.quantity);

const equipmentPiece = z.union([
  z.strictObject({ kind: z.literal('item'), item: slug, quantity }),
  z.strictObject({
    kind: z.literal('category'),
    weapon: z.enum(WEAPON_CLASSES),
    range: z.enum(['melee', 'ranged']).exactOptional(),
    quantity,
  }),
  z.strictObject({ kind: z.literal('category'), category: z.enum(EQUIPMENT_CATEGORIES) }),
  z.strictObject({ kind: z.literal('text'), name: required(PACK_LIMITS.nameMaxLength) }),
]);

const equipmentOption = z.union([
  equipmentPiece,
  z.strictObject({ kind: z.literal('bundle'), items: z.array(equipmentPiece).min(2).max(PACK_LIMITS.equipmentOptionsMax) }),
]);

const equipmentOptions = z.array(equipmentOption).max(PACK_LIMITS.equipmentOptionsMax);

const progressionSchema = z.strictObject({
  saves: z.array(ability).max(ABILITIES.length).refine(unique),
  proficiencies: effects,
  multiclass: z.strictObject({
    prerequisites: z.array(z.array(abilityMinimum).min(1).max(ABILITIES.length)).max(ABILITIES.length),
    proficiencies: effects,
  }),
  spellcasting: spellcastingSchema.nullable(),
  subclassLevel: ranged(FEATURE_LEVEL),
  asiLevels: z.array(ranged(FEATURE_LEVEL)).max(LEVELS).refine(ascending),
  startingEquipment: z.strictObject({
    fixed: equipmentOptions,
    choices: z
      .array(z.strictObject({ id: slug, options: equipmentOptions.min(1) }))
      .max(PACK_LIMITS.equipmentOptionsMax)
      .refine((choices) => unique(choices.map((choice) => choice.id))),
  }),
  startingGold: z
    .strictObject({ dice: z.string().regex(DICE_PATTERN), times: z.int().min(1).max(100) })
    .nullable(),
});

const weaponData = z.strictObject({
  class: z.enum(WEAPON_CLASSES),
  range: z.enum(['melee', 'ranged']),
  damage: z.strictObject({ dice: z.string().regex(DICE_PATTERN), type: required(PACK_LIMITS.shortTextMaxLength) }).nullable(),
  versatile: z.string().regex(DICE_PATTERN).nullable(),
  properties: z.array(z.enum(WEAPON_PROPERTIES)).max(WEAPON_PROPERTIES.length).refine(unique),
  reach: z.strictObject({ normal: ranged(FEET), long: ranged(FEET) }).nullable(),
  bonus: ranged(MAGIC_BONUS),
  base: slug.nullable().default(null),
});

const armorData = z.strictObject({
  category: z.enum(ARMOR_CLASSES),
  base: ranged(ARMOR_CLASS_BASE),
  dexBonus: z.boolean(),
  maxDex: ranged(GEAR_LIMITS.maxDex).nullable(),
  strength: ranged(CHARACTER_LIMITS.abilityScore).nullable(),
  stealthDisadvantage: z.boolean(),
  bonus: ranged(MAGIC_BONUS),
});

const gear = { weapon: weaponData.nullable().default(null), armor: armorData.nullable().default(null) };

export const weaponDataSchema = weaponData;
export const armorDataSchema = armorData;
const size = { size: z.enum(SIZES).nullable().default(null) };
const requires = { requires: requirementSchema.nullable().default(null) };
const focus = { focus: z.enum(FOCUS_KINDS).nullable().default(null) };

const focusOnlyOnFocus = (item: { category: (typeof ITEM_CATEGORIES)[number]; focus: FocusKind | null }) =>
  item.focus === null || item.category === 'focus';
const holdsOnlyIfContainer = (entry: { isContainer: boolean; contentsWeightless: boolean }) =>
  !entry.contentsWeightless || entry.isContainer;
const bundleIsOneContainer = (item: { isContainer: boolean; bundle: number }) => !item.isContainer || item.bundle === 1;
const pieceValueFits = (item: { value: { amount: number; coin: (typeof COINS)[number] } | null; bundle: number }) =>
  item.value === null || pieceValue(item.value, item.bundle).amount <= ITEM_LIMITS.valueAmount.max;

const spellFields = {
  ...entryFields,
  level: ranged(PLAY_LIMITS.spellLevel),
  school: z.enum(SPELL_SCHOOLS),
  castingTime: required(PACK_LIMITS.shortTextMaxLength),
  range: required(PACK_LIMITS.shortTextMaxLength),
  duration: required(PACK_LIMITS.shortTextMaxLength),
  components: z.strictObject({
    verbal: z.boolean(),
    somatic: z.boolean(),
    material: required(PACK_LIMITS.materialMaxLength).nullable(),
  }),
  concentration: z.boolean(),
  ritual: z.boolean(),
  classes: references,
};

export const SPELL_DAMAGE_ROLLS_MAX = 3;
export const SPELL_COUNT = { min: 1, max: 20 };
const CHARACTER_LEVEL_KEY = /^([1-9]|1\d|20)$/;
const SLOT_LEVEL_KEY = /^[1-9]$/;
const byLevel = <T extends z.ZodType>(key: RegExp, cell: T) =>
  z.record(z.string().regex(key), cell).refine((table) => Object.keys(table).length > 0);
const diceTable = (key: RegExp) => byLevel(key, z.string().regex(SPELL_DICE_PATTERN));
const countTable = (key: RegExp) => byLevel(key, ranged(SPELL_COUNT));
const oneTable = (tables: { atCharacterLevel?: unknown; atSlotLevel?: unknown }) =>
  (tables.atCharacterLevel === undefined) !== (tables.atSlotLevel === undefined);
// "0" is the modifier alone, so only a table that adds the modifier has it.
const modifierAlone = (tables: { atCharacterLevel?: Record<string, string>; atSlotLevel?: Record<string, string>; plusModifier?: true }) =>
  tables.plusModifier === true || ![...Object.values(tables.atCharacterLevel ?? {}), ...Object.values(tables.atSlotLevel ?? {})].includes('0');

const spellDamageRoll = z
  .strictObject({
    type: required(PACK_LIMITS.shortTextMaxLength),
    atCharacterLevel: diceTable(CHARACTER_LEVEL_KEY).exactOptional(),
    atSlotLevel: diceTable(SLOT_LEVEL_KEY).exactOptional(),
    plusModifier: z.literal(true).exactOptional(),
    save: z.literal(true).exactOptional(),
    instead: z.literal(true).exactOptional(),
    another: z.literal(true).exactOptional(),
  })
  .refine(oneTable)
  .refine(modifierAlone)
  .refine((roll) => roll.instead === undefined || roll.save === undefined)
  .refine((roll) => roll.another === undefined || (roll.save === undefined && roll.instead === undefined));

// Packs written before spell lines keep the attack or the save in the damage, lifted to the spell when read.
const spellDamage = z
  .strictObject({
    attack: z.enum(SPELL_ATTACKS).exclude(['weapon']).exactOptional(),
    save: ability.exactOptional(),
    rolls: z.array(spellDamageRoll).min(1).max(SPELL_DAMAGE_ROLLS_MAX),
  })
  .refine((damage) => damage.attack === undefined || damage.save === undefined);

const spellLineFields = {
  attack: z.enum(SPELL_ATTACKS).exactOptional(),
  save: z.strictObject({ ability, success: z.enum(SPELL_SAVE_SUCCESS).exactOptional() }).exactOptional(),
  damage: spellDamage.exactOptional(),
  count: z
    .strictObject({
      noun: z.enum(SPELL_COUNT_NOUNS),
      atCharacterLevel: countTable(CHARACTER_LEVEL_KEY).exactOptional(),
      atSlotLevel: countTable(SLOT_LEVEL_KEY).exactOptional(),
    })
    .refine(oneTable)
    .exactOptional(),
  conditions: z.array(z.enum(CONDITIONS)).min(1).max(CONDITIONS.length).refine(unique).exactOptional(),
  heal: z
    .strictObject({
      kind: z.enum(SPELL_HEAL_KINDS),
      atSlotLevel: diceTable(SLOT_LEVEL_KEY),
      plusModifier: z.literal(true).exactOptional(),
    })
    .refine(modifierAlone)
    .exactOptional(),
};

const legacyHitAlone = (spell: { attack?: unknown; save?: unknown; damage?: { attack?: unknown; save?: unknown } }) =>
  (spell.damage?.attack === undefined && spell.damage?.save === undefined) || (spell.attack === undefined && spell.save === undefined);

type LevelTables = { atCharacterLevel?: Readonly<Record<number, unknown>>; atSlotLevel?: Readonly<Record<number, unknown>> };

// A cantrip's table starts at character level 1, a spell's at its own slot level and never below it.
const fitsLevel = (level: number, { atCharacterLevel, atSlotLevel }: LevelTables) =>
  level === 0
    ? atCharacterLevel?.[1] !== undefined
    : atSlotLevel?.[level] !== undefined && Object.keys(atSlotLevel).every((key) => Number(key) >= level);

// A cantrip's damage rolls go by character level but can start above 1st (booming blade's thunder on a hit starts at
// 5th).
const tablesFitLevel = (spell: { level: number; damage?: { rolls: readonly LevelTables[] }; count?: LevelTables; heal?: LevelTables }) => {
  const rolls = spell.damage?.rolls ?? [];
  const single = [...(spell.count === undefined ? [] : [spell.count]), ...(spell.heal === undefined ? [] : [spell.heal])];
  if (spell.level > 0) {
    return [...rolls, ...single].every((tables) => fitsLevel(spell.level, tables));
  }
  return rolls.every((roll) => roll.atCharacterLevel !== undefined) && single.every((tables) => fitsLevel(0, tables));
};

// A roll marked as the save's sorts it from the attack's, so the spell has both.
const rollSaveWithBoth = (spell: Pick<SpellEntry, 'attack' | 'save' | 'damage'>) =>
  (spell.attack !== undefined && spell.save !== undefined) || !(spell.damage?.rolls.some((roll) => roll.save === true) ?? false);

const halfWithDamage = (spell: Pick<SpellEntry, 'save' | 'damage'>) => spell.save?.success !== 'half' || spell.damage !== undefined;

const insteadOnWeapon = (spell: Pick<SpellEntry, 'attack' | 'damage'>) =>
  spell.attack === 'weapon' || !(spell.damage?.rolls.some((roll) => roll.instead === true) ?? false);

const itemFields = {
  ...entryFields,
  category: z.enum(ITEM_CATEGORIES),
  weightHundredths: weight,
  value,
  bundle: ranged(ITEM_LIMITS.quantity),
  isContainer: z.boolean(),
  contentsWeightless: z.boolean(),
  contents: z
    .array(z.strictObject({ item: slug, quantity: ranged(ITEM_LIMITS.quantity) }))
    .max(PACK_LIMITS.referencesMax),
};

const magicItemFields = {
  ...entryFields,
  kind: z.enum(MAGIC_ITEM_KINDS),
  rarity: z.enum(RARITIES),
  attunement: z
    .strictObject({ required: z.boolean(), by: required(PACK_LIMITS.textMaxLength).nullable() })
    .refine((attunement) => attunement.required || attunement.by === null),
  charges: z.strictObject({ max: ranged(PLAY_LIMITS.resourceMax), recovery: recoverySchema }).nullable(),
  weightHundredths: weight,
  isContainer: z.boolean(),
  contentsWeightless: z.boolean(),
  variantOf: slug.nullable(),
};

const toolFields = {
  ...entryFields,
  category: z.enum(TOOL_CATEGORIES),
  ability: z.enum(ABILITIES).nullable(),
  weightHundredths: weight,
  value,
};

const languageFields = {
  ...entryFields,
  kind: z.enum(LANGUAGE_KINDS),
  script: required(PACK_LIMITS.shortTextMaxLength).nullable(),
  speakers: plain(PACK_LIMITS.textMaxLength),
};

const classFields = { ...entryFields, hitDie: z.enum(HIT_DICE), subclassTitle: required(PACK_LIMITS.shortTextMaxLength) };

const subclassFields = { ...entryFields, class: slug, title: required(PACK_LIMITS.nameMaxLength).optional() };

const subraceFields = { ...entryFields, parent: z.strictObject({ type: z.enum(SUBRACE_PARENT_TYPES), slug }) };

const backgroundFields = {
  ...entryFields,
  startingEquipment: z
    .array(
      z.strictObject({
        name: required(PACK_LIMITS.nameMaxLength),
        item: slug.nullable(),
        quantity: ranged(ITEM_LIMITS.quantity),
      }),
    )
    .max(PACK_LIMITS.referencesMax),
  startingCoins: z.record(z.enum(COINS), ranged(COIN_LIMITS.amount)),
};

const featFields = { ...entryFields, prerequisite: required(PACK_LIMITS.textMaxLength).nullable() };

const featureFields = {
  ...entryFields,
  owner: z.strictObject({ type: z.enum(FEATURE_OWNER_TYPES), slug }),
  level: ranged(FEATURE_LEVEL).nullable(),
  parent: slug.nullable(),
};

const referenceFields = { ...entryFields, about: z.strictObject({ type: z.enum(ENTRY_TYPES), slug }).nullable() };

const creatureTerm = z.union([
  z.strictObject({
    kind: z.enum(CREATURE_TERM_KINDS).exclude(['abilityModifier', 'spellLevel']),
    times: ranged(CREATURE_LIMITS.termTimes).exactOptional(),
  }),
  z.strictObject({ kind: z.literal('abilityModifier'), ability, times: ranged(CREATURE_LIMITS.termTimes).exactOptional() }),
  z.strictObject({
    kind: z.literal('spellLevel'),
    above: ranged(CREATURE_LIMITS.spellLevelAbove),
    times: ranged(CREATURE_LIMITS.termTimes).exactOptional(),
  }),
]);

// A number adds a term once, an ability modifier once per ability.
export const termKey = (term: CreatureTerm | { kind: CreatureTerm['kind']; ability: Ability }) =>
  term.kind === 'abilityModifier' ? `${term.kind}:${term.ability}` : term.kind;

const creatureNumberSchema = ({ min, max }: { min: number; max: number }): z.ZodType<CreatureNumber> =>
  z.union([
    ranged({ min, max }),
    z.strictObject({
      base: ranged({ min: Math.min(min, 0), max }),
      plus: z
        .array(creatureTerm)
        .min(1)
        .max(PACK_LIMITS.creatureTermsMax)
        .refine((terms) => unique(terms.map(termKey))),
    }),
  ]);

// Flat damage has no dice, so it needs a bonus above 0.
const creatureDamage = z
  .strictObject({
    dice: z.string().regex(CREATURE_DICE_PATTERN).nullable(),
    bonus: creatureNumberSchema(CREATURE_LIMITS.damageBonus),
    type: required(PACK_LIMITS.shortTextMaxLength),
  })
  .refine((part) => part.dice !== null || typeof part.bonus !== 'number' || part.bonus > 0);

const creatureUses = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('perDay'), count: ranged(CREATURE_LIMITS.uses) }),
  z.strictObject({ kind: z.literal('recharge'), min: ranged(CREATURE_LIMITS.recharge) }),
  z.strictObject({ kind: z.literal('rest'), count: ranged(CREATURE_LIMITS.uses), rest: z.enum(CREATURE_RESTS) }),
]);

const creatureAttack = z
  .strictObject({
    name: required(PACK_LIMITS.nameMaxLength),
    type: z.enum(CREATURE_ATTACK_TYPES),
    toHit: creatureNumberSchema(CREATURE_LIMITS.bonus),
    ability: ability.nullable(),
    reach: ranged(CREATURE_LIMITS.reach).nullable(),
    range: z
      .strictObject({ normal: ranged(CREATURE_LIMITS.range), long: ranged(CREATURE_LIMITS.range).nullable() })
      .refine((range) => range.long === null || range.long > range.normal)
      .nullable(),
    damage: z.array(creatureDamage).max(PACK_LIMITS.creatureDamagePartsMax),
    text: lines(PACK_LIMITS.paragraphMaxLength).nullable(),
    uses: creatureUses.nullable().default(null),
  })
  .refine((attack) => (attack.type === 'melee' ? attack.reach !== null && attack.range === null : attack.range !== null && attack.reach === null))
  // The owner's spell attack makes the to-hit exactly when no score of the creature does.
  .refine((attack) => (attack.ability === null) === (typeof attack.toHit !== 'number' && attack.toHit.plus.some((term) => term.kind === 'spellAttack')));

const score = ranged(CHARACTER_LIMITS.abilityScore);
const creatureSpeed = ranged(CREATURE_LIMITS.speed).exactOptional();
const damageTraits = z.array(required(PACK_LIMITS.shortTextMaxLength)).max(PACK_LIMITS.creatureDamageTraitsMax).refine(unique);

const creatureFields = {
  ...entryFields,
  size: z.enum(CREATURE_SIZES),
  creatureType: z.enum(CREATURE_TYPES),
  swarm: z.enum(CREATURE_SIZES).nullable(),
  alignment: required(PACK_LIMITS.shortTextMaxLength).nullable(),
  armorClass: z.strictObject({
    value: creatureNumberSchema(CREATURE_LIMITS.armorClass),
    note: required(PACK_LIMITS.shortTextMaxLength).nullable(),
  }),
  hitPoints: z.strictObject({
    average: creatureNumberSchema(CREATURE_LIMITS.hitPoints),
    dice: z.strictObject({ die: z.enum(CREATURE_HIT_DICE), count: creatureNumberSchema(CREATURE_LIMITS.hitDice) }).nullable(),
  }),
  speed: z
    .strictObject({
      walk: ranged(FEET),
      fly: creatureSpeed,
      swim: creatureSpeed,
      climb: creatureSpeed,
      burrow: creatureSpeed,
      hover: z.literal(true).exactOptional(),
    })
    .refine((speed) => speed.hover === undefined || speed.fly !== undefined),
  scores: z.strictObject({ str: score, dex: score, con: score, int: score, wis: score, cha: score }),
  saves: z
    .array(z.strictObject({ ability, bonus: creatureNumberSchema(CREATURE_LIMITS.bonus) }))
    .max(ABILITIES.length)
    .refine((saves) => unique(saves.map((save) => save.ability))),
  skills: z
    .array(z.strictObject({ skill, bonus: creatureNumberSchema(CREATURE_LIMITS.bonus) }))
    .max(SKILL_IDS.length)
    .refine((skills) => unique(skills.map((each) => each.skill))),
  senses: z
    .array(z.strictObject({ sense: z.enum(SENSES), range: ranged(EFFECT_LIMITS.senseRange) }))
    .max(SENSES.length)
    .refine((senses) => unique(senses.map((each) => each.sense))),
  passivePerception: creatureNumberSchema(CREATURE_LIMITS.passivePerception),
  languages: required(PACK_LIMITS.textMaxLength).nullable(),
  challenge: z.enum(CHALLENGE_RATINGS).nullable(),
  proficiencyBonus: creatureNumberSchema(CREATURE_LIMITS.proficiencyBonus),
  vulnerabilities: damageTraits,
  resistances: damageTraits,
  immunities: damageTraits,
  conditionImmunities: z.array(z.enum(CREATURE_CONDITIONS)).max(CREATURE_CONDITIONS.length).refine(unique),
  traits: z
    .array(z.strictObject({ name: required(PACK_LIMITS.nameMaxLength), text: lines(PACK_LIMITS.paragraphMaxLength) }))
    .max(PACK_LIMITS.creatureTraitsMax),
  attacks: z.array(creatureAttack).max(PACK_LIMITS.creatureAttacksMax),
  actions: z
    .array(
      z.strictObject({
        name: required(PACK_LIMITS.nameMaxLength),
        text: lines(PACK_LIMITS.paragraphMaxLength),
        uses: creatureUses.nullable(),
        timing: z.enum(CREATURE_ACTION_TIMINGS),
      }),
    )
    .max(PACK_LIMITS.creatureActionsMax),
};

// The stat block's prose counts toward the entry's text limit.
const creatureTextFits = (creature: Pick<CreatureData, 'traits' | 'attacks' | 'actions'> & { text: readonly TextBlock[] }) =>
  entryTextLength(creature.text) +
    [...creature.traits, ...creature.actions].reduce((sum, part) => sum + part.text.length, 0) +
    creature.attacks.reduce((sum, attack) => sum + (attack.text?.length ?? 0), 0) <=
  PACK_LIMITS.entryTextMax;

// A companion counts the uses it spends by attack or action name.
const creaturePartNamesUnique = (creature: Pick<CreatureData, 'attacks' | 'actions'>) =>
  unique([...creature.attacks, ...creature.actions].map((part) => part.name));

const titledByName =<E extends { name: string; title?: string | undefined }>({ title, ...entry }: E) => ({
  ...entry,
  title: title ?? entry.name,
});

const entrySchemasV1 = {
  class: z.strictObject(classFields).refine(withinTextLimit),
  subclass: z.strictObject(subclassFields).refine(withinTextLimit).transform(titledByName),
  race: z.strictObject(entryFields).refine(withinTextLimit),
  subrace: z.strictObject(subraceFields).refine(withinTextLimit),
  background: z.strictObject(backgroundFields).refine(withinTextLimit),
  feat: z.strictObject(featFields).refine(withinTextLimit),
  feature: z.strictObject(featureFields).refine(withinTextLimit),
  spell: z.strictObject(spellFields).refine(withinTextLimit),
  item: z
    .strictObject(itemFields)
    .refine(withinTextLimit)
    .refine(holdsOnlyIfContainer)
    .refine(bundleIsOneContainer)
    .refine(pieceValueFits),
  'magic-item': z.strictObject(magicItemFields).refine(withinTextLimit).refine(holdsOnlyIfContainer),
  tool: z.strictObject(toolFields).refine(withinTextLimit),
  language: z.strictObject(languageFields).refine(withinTextLimit),
  reference: z.strictObject(referenceFields).refine(withinTextLimit),
};

const entrySchemas = {
  class: z
    .strictObject({ ...classFields, ...withEffects, progression: progressionSchema })
    .refine(withinTextLimit)
    .refine(effectIdsUnique),
  subclass: z
    .strictObject({ ...subclassFields, ...withEffects, spellcasting: spellcastingSchema.nullable().default(null) })
    .refine(withinTextLimit)
    .refine(effectIdsUnique)
    .transform(titledByName),
  race: z
    .strictObject({ ...entryFields, ...withEffects, ...size })
    .refine(withinTextLimit)
    .refine(effectIdsUnique),
  subrace: z
    .strictObject({ ...subraceFields, ...withEffects, ...size, ...subraceReplaces })
    .refine(withinTextLimit)
    .refine(effectIdsUnique),
  background: z
    .strictObject({ ...backgroundFields, ...withEffects })
    .refine(withinTextLimit)
    .refine(effectIdsUnique),
  feat: z
    .strictObject({ ...featFields, ...withEffects, ...requires, ...replaces, repeatable: z.boolean().exactOptional() })
    .refine(withinTextLimit)
    .refine(effectIdsUnique),
  feature: z
    .strictObject({ ...featureFields, ...withEffects, ...requires, ...replaces })
    .refine(withinTextLimit)
    .refine(effectIdsUnique),
  spell: z
    .strictObject({ ...spellFields, ...withoutEffects, ...spellLineFields, summons: summonsSchema.exactOptional() })
    .refine(legacyHitAlone)
    .transform(liftSpellHit)
    .refine(withinTextLimit)
    .refine(tablesFitLevel)
    .refine(rollSaveWithBoth)
    .refine(halfWithDamage)
    .refine(insteadOnWeapon),
  item: z
    .strictObject({ ...itemFields, ...withEffects, ...gear, ...focus })
    .refine(withinTextLimit)
    .refine(holdsOnlyIfContainer)
    .refine(bundleIsOneContainer)
    .refine(pieceValueFits)
    .refine(focusOnlyOnFocus)
    .refine(effectIdsUnique),
  'magic-item': z
    .strictObject({ ...magicItemFields, ...withEffects, ...gear })
    .refine(withinTextLimit)
    .refine(holdsOnlyIfContainer)
    .refine(effectIdsUnique)
    .refine(noSharedResource),
  tool: z.strictObject({ ...toolFields, ...withoutEffects }).refine(withinTextLimit),
  language: z.strictObject({ ...languageFields, ...withoutEffects }).refine(withinTextLimit),
  creature: z.strictObject({ ...creatureFields, ...withoutEffects }).refine(creatureTextFits).refine(creaturePartNamesUnique),
  reference: z.strictObject({ ...referenceFields, ...withoutEffects }).refine(withinTextLimit),
};

export const creatureEntrySchema = entrySchemas.creature;

const optionalRule = z
  .strictObject({ id: required(ENTRY_ID_MAX_LENGTH), name: required(PACK_LIMITS.nameMaxLength), text })
  .refine(withinTextLimit);

const headerFields = {
  format: z.literal(PACK_FORMAT),
  id: packId,
  name: required(PACK_LIMITS.nameMaxLength),
  version: z.int().min(1),
  edition: z.enum(EDITIONS),
  source: z.strictObject({ name: required(PACK_LIMITS.nameMaxLength), url: url.nullable() }),
  licence: z.strictObject({ name: required(PACK_LIMITS.nameMaxLength), url: url.nullable() }),
  attribution: required(PACK_LIMITS.attributionMaxLength),
  notices: z.array(required(PACK_LIMITS.noticeMaxLength)).max(PACK_LIMITS.noticesMax),
  optionalRules: z.array(optionalRule).max(PACK_LIMITS.optionalRulesMax),
};

interface CheckedPack {
  id: string;
  edition: string;
  optionalRules: readonly { id: string }[];
  // Format 1 has no creatures.
  entries: Partial<Record<keyof PackEntries, readonly { id: string; edition: string; rule: string | null }[]>>;
}

function checkPack(pack: CheckedPack, context: z.RefinementCtx): void {
  const ruleIds = pack.optionalRules.map((rule) => rule.id);
  if (!ruleIds.every((id) => isEntryIdOf(id, pack.id, 'rule')) || !unique(ruleIds)) {
    context.addIssue({ code: 'custom', message: 'Invalid optional rule id.', path: ['optionalRules'] });
  }
  const knownRule = (rule: string | null) =>
    rule === null || (packIdOf(rule) === pack.id ? ruleIds.includes(rule) : CORE_RULE_IDS.includes(rule));
  const ids: string[] = [];
  for (const type of ENTRY_TYPES) {
    const key = ENTRY_KEYS[type];
    const entries = pack.entries[key] ?? [];
    if (!entries.every((entry) => isEntryIdOf(entry.id, pack.id, type))) {
      context.addIssue({ code: 'custom', message: `Entry id that does not fit ${key}.`, path: ['entries', key] });
    }
    if (entries.some((entry) => entry.edition !== pack.edition)) {
      context.addIssue({ code: 'custom', message: `Entry of another edition in ${key}.`, path: ['entries', key] });
    }
    if (!entries.every((entry) => knownRule(entry.rule))) {
      const message = `Entry with an unknown optional rule in ${key}.`;
      context.addIssue({ code: 'custom', message, path: ['entries', key] });
    }
    ids.push(...entries.map((entry) => entry.id));
  }
  if (ids.length > PACK_LIMITS.entriesMax) {
    context.addIssue({ code: 'custom', message: 'Too many entries.', path: ['entries'] });
  }
  if (!unique(ids)) {
    context.addIssue({ code: 'custom', message: 'Duplicate entry id.', path: ['entries'] });
  }
}

const entryListsV1 = z.strictObject({
  classes: z.array(entrySchemasV1.class),
  subclasses: z.array(entrySchemasV1.subclass),
  races: z.array(entrySchemasV1.race),
  subraces: z.array(entrySchemasV1.subrace),
  backgrounds: z.array(entrySchemasV1.background),
  feats: z.array(entrySchemasV1.feat),
  features: z.array(entrySchemasV1.feature),
  spells: z.array(entrySchemasV1.spell),
  items: z.array(entrySchemasV1.item),
  magicItems: z.array(entrySchemasV1['magic-item']),
  tools: z.array(entrySchemasV1.tool),
  languages: z.array(entrySchemasV1.language),
  references: z.array(entrySchemasV1.reference).default([]),
});

const entryLists = z.strictObject({
  classes: z.array(entrySchemas.class),
  subclasses: z.array(entrySchemas.subclass),
  races: z.array(entrySchemas.race),
  subraces: z.array(entrySchemas.subrace),
  backgrounds: z.array(entrySchemas.background),
  feats: z.array(entrySchemas.feat),
  features: z.array(entrySchemas.feature),
  spells: z.array(entrySchemas.spell),
  items: z.array(entrySchemas.item),
  magicItems: z.array(entrySchemas['magic-item']),
  tools: z.array(entrySchemas.tool),
  languages: z.array(entrySchemas.language),
  creatures: z.array(entrySchemas.creature).default([]),
  references: z.array(entrySchemas.reference).default([]),
});

const packSchemaV1 = z
  .strictObject({ ...headerFields, formatVersion: z.literal(1), entries: entryListsV1 })
  .superRefine(checkPack);

// Formats 2 and 3 read with the current lists, creatures defaulting to none. A pack's stored header can lag behind the
// current format (a backup exports it as imported), so a format 3 header may hold format 4 entries and effects.
const packSchemaV2 = z
  .strictObject({ ...headerFields, formatVersion: z.literal([2, 3]), entries: entryLists })
  .superRefine(checkPack);

const packSchemaV4 = z
  .strictObject({ ...headerFields, formatVersion: z.literal(PACK_FORMAT_VERSION), entries: entryLists })
  .superRefine(checkPack);

// Any format; an older pack comes out upgraded.
export const packFileSchema = z.discriminatedUnion('formatVersion', [
  packSchemaV4,
  packSchemaV2.transform(upgradePackV2),
  packSchemaV1.transform((pack) => upgradePackV2(upgradePackV1(pack))),
]);

export const libraryRefSchema = z
  .strictObject({ packId, entryId: required(ENTRY_ID_MAX_LENGTH) })
  .refine((ref) => ref.entryId.startsWith(`${ref.packId}:`) && ref.entryId.length > ref.packId.length + 1);

export const packIdSchema = packId;

const homebrewPackId = packId.refine(isHomebrewPackId);

export const homebrewPackSchema = z.strictObject({
  id: homebrewPackId,
  name: required(PACK_LIMITS.nameMaxLength),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export function isStorableHomebrewPack(pack: HomebrewPack): boolean {
  return homebrewPackSchema.safeParse(pack).success;
}

const homebrewRow = <T extends EntryType, S extends z.ZodType>(type: T, entry: S) =>
  z.strictObject({
    id: required(ENTRY_ID_MAX_LENGTH),
    packId: homebrewPackId,
    type: z.literal(type),
    entry,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

const isHomebrewRow = (row: { id: string; packId: string; type: EntryType; entry: { id: string; edition: string; rule: string | null } }) =>
  row.id === row.entry.id &&
  isEntryIdOf(row.id, row.packId, row.type) &&
  row.entry.edition === HOMEBREW_EDITION &&
  row.entry.rule === null;

export const homebrewEntrySchema = z
  .discriminatedUnion('type', [
    homebrewRow('class', entrySchemas.class),
    homebrewRow('subclass', entrySchemas.subclass),
    homebrewRow('race', entrySchemas.race),
    homebrewRow('subrace', entrySchemas.subrace),
    homebrewRow('background', entrySchemas.background),
    homebrewRow('feat', entrySchemas.feat),
    homebrewRow('feature', entrySchemas.feature),
    homebrewRow('spell', entrySchemas.spell),
    homebrewRow('item', entrySchemas.item),
    homebrewRow('magic-item', entrySchemas['magic-item']),
    homebrewRow('tool', entrySchemas.tool),
    homebrewRow('language', entrySchemas.language),
    homebrewRow('creature', entrySchemas.creature),
    homebrewRow('reference', entrySchemas.reference),
  ])
  .refine(isHomebrewRow);

// Homebrew backed up before pack format 2 comes out upgraded.
export const homebrewEntrySchemaV1 = z
  .discriminatedUnion('type', [
    homebrewRow('class', entrySchemasV1.class),
    homebrewRow('subclass', entrySchemasV1.subclass),
    homebrewRow('race', entrySchemasV1.race),
    homebrewRow('subrace', entrySchemasV1.subrace),
    homebrewRow('background', entrySchemasV1.background),
    homebrewRow('feat', entrySchemasV1.feat),
    homebrewRow('feature', entrySchemasV1.feature),
    homebrewRow('spell', entrySchemasV1.spell),
    homebrewRow('item', entrySchemasV1.item),
    homebrewRow('magic-item', entrySchemasV1['magic-item']),
    homebrewRow('tool', entrySchemasV1.tool),
    homebrewRow('language', entrySchemasV1.language),
    homebrewRow('reference', entrySchemasV1.reference),
  ])
  .refine(isHomebrewRow)
  .transform(
    (row): HomebrewEntry => ({ ...upgradeLibraryEntryV1(row), createdAt: row.createdAt, updatedAt: row.updatedAt }),
  );

export function isStorableHomebrewEntry(entry: HomebrewEntry): boolean {
  return homebrewEntrySchema.safeParse(entry).success;
}

export type PackRejection = 'invalid' | 'newer-version' | 'too-large';

export type PackResult = { ok: true; pack: PackFile } | { ok: false; reason: PackRejection };

const versionHeaderSchema = z.object({ format: z.literal(PACK_FORMAT), formatVersion: z.number() });

export function parsePack(input: string): PackResult {
  if (utf8ByteLength(input) > PACK_LIMITS.fileMaxBytes) {
    return { ok: false, reason: 'too-large' };
  }
  let json: unknown;
  try {
    json = JSON.parse(input);
  } catch {
    return { ok: false, reason: 'invalid' };
  }
  const header = versionHeaderSchema.safeParse(json);
  if (!header.success) {
    return { ok: false, reason: 'invalid' };
  }
  switch (header.data.formatVersion) {
    case 1: {
      const parsed = packSchemaV1.safeParse(json);
      return parsed.success ? { ok: true, pack: upgradePackV2(upgradePackV1(parsed.data)) } : { ok: false, reason: 'invalid' };
    }
    case 2:
    case 3: {
      const parsed = packSchemaV2.safeParse(json);
      return parsed.success ? { ok: true, pack: upgradePackV2(parsed.data) } : { ok: false, reason: 'invalid' };
    }
    case PACK_FORMAT_VERSION: {
      const parsed = packSchemaV4.safeParse(json);
      return parsed.success ? { ok: true, pack: parsed.data } : { ok: false, reason: 'invalid' };
    }
    default:
      return { ok: false, reason: header.data.formatVersion > PACK_FORMAT_VERSION ? 'newer-version' : 'invalid' };
  }
}
