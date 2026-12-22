import { ABILITIES, type Ability } from '@/rules/abilities';
import { SKILL_IDS, type SkillId } from '@/rules/skills';
import { CHARACTER_LIMITS } from './character';
import { parseBonusField, parseNumberField, type FieldIssue, type FieldResult } from './characterInput';
import { choiceIdBase, freeChoiceId, type ChoiceIds, type ChoiceType } from './choiceIds';
import {
  ARMOR_CLASSES,
  SENSES,
  SWAP_CANTRIPS,
  WEAPON_CLASSES,
  type AC_FORMULA_WHEN,
  type BodyArmorClass,
  type ChoiceSpec,
  type Effect,
  type EffectKind,
  type FreeCasts,
  type ProficiencyType,
  type Size,
  type SpeedMode,
  type SpellGrant,
  type SwapAt,
  type Value,
} from './effects';
import {
  blankValueForm,
  fieldOf,
  firstStep,
  name,
  optionalNumber,
  parseSteps,
  parseValueForm,
  picked,
  recoveryInto,
  shortText,
  stepFields,
  stepForms,
  text,
  valueFields,
  valueFormFrom,
  valueInto,
  VALUE_PREFIX,
  whenFormOf,
  whenOf,
  withOptional,
  type Issues,
  type StepFields,
  type StepForm,
  type ValueFields,
  type ValueForm,
  type WhenForm,
} from './effectFormParts';
import {
  blankBonusForm,
  blankPlayForm,
  blankReference,
  FEATURE_FROMS,
  playEffectOf,
  playFormFields,
  playFormFrom,
  playMoreFilled,
  referenceFields,
  referenceFormFrom,
  stateReferenceOf,
  type PlayField,
  type PlayForm,
  type RecoveryPrefix,
  type ReferenceForm,
  type RegainValuePrefix,
  type HEAL_PREFIX,
} from './effectFormPlay';
import {
  blankCreatureForm,
  creatureEffectOf,
  creatureFormFields,
  creatureFormFrom,
  creatureMoreFilled,
  type CreatureForm,
  type CreatureFormField,
} from './effectFormCreatures';
import { stepsFromTable, tableFromSteps } from './levelSteps';
import { slugOf } from './library';
import { PACK_LIMITS, SPELL_SCHOOLS, type EntryType, type LibraryEntry, type SpellSchool, type ToolCategory } from './pack';
import { EFFECT_LIMITS, effectSchema, FEATURE_LEVEL, GEAR_LIMITS, noSharedResource, SLOT_LEVEL } from './packSchema';
import { PLAY_LIMITS } from './play';
import { blankRecoveryForm, recoveryFormFrom, RECOVERY_FORM_TEXT_FIELDS, type RecoveryForm, type RecoveryFormIssues, type RecoveryFormTextField } from './resourceInput';

export { blankValueForm, DIVIDES, parseValueForm, VALUE_PREFIX, valueFormFrom, type StepForm, type ValueForm, type WhenForm } from './effectFormParts';
export {
  blankCostForm,
  blankRecoveryStep,
  BONUS_CHECKS,
  costFields,
  dropChoices,
  FEATURE_FROMS,
  featurePickFrom,
  HEAL_PREFIX,
  isSpellBonusTarget,
  MAGICAL_KINDS,
  MAX_LEVEL_KINDS,
  PICK_CHANGES,
  PICK_KINDS,
  PROFICIENCY_ROLLS,
  REFERENCE_KINDS,
  REGAIN_AMOUNTS,
  REGAIN_KINDS,
  recoveryStepFields,
  referenceFields,
  regainFields,
  ROLL_BONUS_TARGETS,
  SHARED_NEW,
  SPELL_BONUS_TARGETS,
  SPELL_DAMAGE_OF,
  spellBonusTargets,
  WEAPON_BONUS_TARGETS,
  type CostForm,
  type HealForm,
  type RecoveryStepForm,
  type ReferenceForm,
  type ReferencePrefix,
  type RegainForm,
  type SpellBonusTarget,
  type SpellDamageOf,
} from './effectFormPlay';

// "What does it do?" offers a bonus to spells as a choice of its own, in the Spells group, beside the bonus to rolls.
export const SPELL_BONUS = 'spellBonus';

export type EffectChoice = EffectKind | typeof SPELL_BONUS;

// The "What does it do?" groups; every kind is in one of them.
export const EFFECT_CHOICE_GROUPS = [
  { group: 'scores', kinds: ['abilityBonus', 'abilityMinimum', 'proficiency', 'advantage', 'disadvantage'] },
  {
    group: 'combat',
    kinds: ['armorClass', 'speed', 'sense', 'resistance', 'immunity', 'bonus', 'criticalRange', 'criticalDice', 'quietArmor', 'naturalWeapon'],
  },
  { group: 'play', kinds: ['resource', 'action', 'state', 'stateChange'] },
  { group: 'creatures', kinds: ['companion', 'creatureRule'] },
  { group: 'spells', kinds: ['spells', 'spellList', SPELL_BONUS, 'ignoresResistance', 'maxHealingDice'] },
  { group: 'options', kinds: ['feature', 'choose', 'swap', 'note'] },
  { group: 'rest', kinds: ['hitDieMinimum'] },
] as const satisfies readonly { group: string; kinds: readonly EffectChoice[] }[];

// The choices in each group, only those of `only` when given, leaving out the groups without any.
export function editableChoiceGroups(
  only?: readonly EffectChoice[],
): { group: (typeof EFFECT_CHOICE_GROUPS)[number]['group']; kinds: EffectChoice[] }[] {
  return EFFECT_CHOICE_GROUPS.map(({ group, kinds }) => ({
    group,
    kinds: kinds.filter((kind) => only?.includes(kind) ?? true),
  })).filter(({ kinds }) => kinds.length > 0);
}

export const PROFICIENCY_TYPES = ['skill', 'save', 'armor', 'weapon', 'tool', 'language'] as const satisfies readonly ProficiencyType[];
export const VALUE_KINDS = ['fixed', 'perLevel', 'abilityModifier', 'proficiencyBonus', 'level'] as const satisfies readonly ValueForm['kind'][];
export const SPEED_HOWS = ['set', 'walk', 'bonus'] as const;
export const WEAPON_KINDS = [...WEAPON_CLASSES, 'item'] as const;
export const BODY_ARMOR_CLASSES = ['light', 'medium', 'heavy'] as const satisfies readonly BodyArmorClass[];

export const CHOICE_TYPES = ['skill', 'expertise', 'tool', 'language', 'weapon', 'ability', 'feature', 'feat', 'size', 'spell'] as const satisfies readonly ChoiceType[];
export const EXPERTISE_FROMS = ['proficient', 'list'] as const;
export const TOOL_FROMS = ['list', 'category'] as const;
export const LANGUAGE_FROMS = ['any', 'standard', 'exotic', 'list'] as const;
export const WEAPON_FROMS = [...WEAPON_CLASSES, 'list'] as const;
export const ABILITY_BONUSES = [1, 2] as const;
export const SPELL_FROMS = ['class', 'list'] as const;
export const SWAP_TARGETS = ['choice', 'cantrips'] as const;
// The group the books give swaps that allow one replacement among them (EFFECTS.md, "Replacing a pick on level-up").
export const SWAP_GROUP = 'versatility';
// The free casts of a spell choice, as a spells effect's rows have theirs under `spells.N`.
export const CHOICE_CASTS = 'freeCasts';

export type { ChoiceIds } from './choiceIds';
export { CHALLENGE_PREFIX, creatureFilterFields, type CreatureFilterForm } from './creatureFilterForm';
export {
  blankCreatureRuleForm,
  blankCreatureRuleParts,
  creatureRuleFields,
  creatureRuleOf,
  creatureRulePartsFrom,
  type CreatureRuleParts,
} from './effectFormCreatures';

export const GRANT_PREPARED = ['always', 'known'] as const satisfies readonly SpellGrant['prepared'][];
export const SPELLS_ABILITIES = ['spellcasting', ...ABILITIES] as const;

type SpeedHow = (typeof SPEED_HOWS)[number];
type WeaponKind = (typeof WEAPON_KINDS)[number];

// How many free casts and when they come back, as a spells effect's rows and a spell choice hold them.
export interface FreeCastsForm {
  casts: ValueForm;
  recovery: RecoveryForm;
}

// `skills` and `tools` serve a skill, tool and expertise choice alike. `id` and `idType`: the id the choice had and its
// type then; a new choice gets one on Save.
export interface ChooseForm extends FreeCastsForm {
  kind: 'choose';
  id: string | null;
  idType: ChoiceType | null;
  count: ValueForm;
  type: ChoiceType;
  anySkill: boolean;
  skills: SkillId[];
  expertiseFrom: (typeof EXPERTISE_FROMS)[number];
  toolFrom: (typeof TOOL_FROMS)[number];
  toolCategory: ToolCategory;
  tools: string[];
  languageFrom: (typeof LANGUAGE_FROMS)[number];
  languages: string[];
  weaponFrom: (typeof WEAPON_FROMS)[number];
  weapons: string[];
  abilityBonus: (typeof ABILITY_BONUSES)[number];
  anyAbility: boolean;
  abilities: Ability[];
  distinct: boolean;
  featureFrom: (typeof FEATURE_FROMS)[number];
  parent: string | null;
  features: string[];
  anyFeat: boolean;
  feats: string[];
  sizes: Size[];
  spellFrom: (typeof SPELL_FROMS)[number];
  // A class slug, or '' for the spells of any class.
  spellList: string;
  minLevel: string;
  maxLevel: string;
  schools: SpellSchool[];
  ritual: boolean;
  spells: string[];
  spellAbility: (typeof SPELLS_ABILITIES)[number];
  freeCasts: boolean;
  castLevel: string;
  swap: SwapAt | '';
}

// One spell of a spells effect. `castLevel`: the free casts' level with free casts, else the level it is cast at will.
export interface SpellGrantForm extends FreeCastsForm {
  spell: string;
  from: string;
  prepared: SpellGrant['prepared'];
  freeCasts: boolean;
  castLevel: string;
}

// `group`: the group id it keeps, or null for none.
interface SwapForm {
  kind: 'swap';
  target: (typeof SWAP_TARGETS)[number];
  owner: string | null;
  choice: string | null;
  at: SwapAt;
  group: string | null;
}

// `state`: the state the effect holds in.
export type EffectForm = { from: string } & (
  | {
      kind: 'proficiency';
      type: ProficiencyType;
      skill: SkillId;
      expertise: boolean;
      ability: Ability;
      armor: string;
      weaponKind: WeaponKind;
      weapon: string | null;
      tool: string | null;
      language: string | null;
    }
  | { kind: 'abilityBonus'; ability: Ability; bonus: string; max: string }
  | { kind: 'abilityMinimum'; ability: Ability; value: string }
  | { kind: 'speed'; mode: SpeedMode; how: SpeedHow; set: string; amount: ValueForm; when: WhenForm; state: ReferenceForm }
  | { kind: 'sense'; sense: (typeof SENSES)[number]; range: string; bonus: string; state: ReferenceForm }
  | { kind: 'resistance'; damage: string; when: WhenForm; state: ReferenceForm }
  | { kind: 'immunity'; to: string; when: WhenForm; state: ReferenceForm }
  | { kind: 'feature'; feature: string | null }
  | { kind: 'note'; label: string; steps: StepForm[]; line: string; state: ReferenceForm }
  | { kind: 'armorClass'; base: string; add: Ability[]; shield: boolean; when: (typeof AC_FORMULA_WHEN)[number] }
  | { kind: 'criticalRange'; min: string }
  | { kind: 'criticalDice'; count: ValueForm }
  | { kind: 'hitDieMinimum' }
  | { kind: 'maxHealingDice' }
  | { kind: 'quietArmor'; category: BodyArmorClass }
  | { kind: 'spells'; ability: (typeof SPELLS_ABILITIES)[number]; grants: SpellGrantForm[] }
  | { kind: 'spellList'; spells: string[]; lists: string[] }
  | { kind: 'ignoresResistance'; damage: string }
  | ChooseForm
  | SwapForm
  | PlayForm
  | CreatureForm
);

export type FormOf<K extends EffectKind> = Extract<EffectForm, { kind: K }>;

type GrantPrefix = `spells.${string}`;
// Where a set of free casts keeps its fields: a spells effect's row, or a spell choice.
export type FreeCastsPrefix = GrantPrefix | typeof CHOICE_CASTS;
type CastsPrefix = `${FreeCastsPrefix}.casts`;
export type ValuePrefix = typeof VALUE_PREFIX | CastsPrefix | RegainValuePrefix | typeof HEAL_PREFIX;
type RecoveryField = `${FreeCastsPrefix}.${RecoveryFormTextField}`;
type GrantField = `${GrantPrefix}.${'from' | 'castLevel'}` | RecoveryField | ValueFields<CastsPrefix>;

export function grantPrefix(index: number): GrantPrefix {
  return `spells.${String(index)}`;
}

export function grantField(index: number, part: 'from' | 'castLevel' | RecoveryFormTextField): GrantField {
  return `${grantPrefix(index)}.${part}`;
}

export function castsOf(prefix: FreeCastsPrefix): CastsPrefix {
  return `${prefix}.casts`;
}

export function recoveryField(prefix: FreeCastsPrefix, field: RecoveryFormTextField): RecoveryField {
  return `${prefix}.${field}`;
}

export type EffectField =
  | 'from'
  | 'bonus'
  | 'max'
  | 'value'
  | 'how'
  | 'set'
  | 'range'
  | 'senseBonus'
  | 'damage'
  | 'to'
  | 'feature'
  | 'tool'
  | 'language'
  | 'weapon'
  | 'label'
  | 'base'
  | 'min'
  | 'options'
  | 'parent'
  | 'minLevel'
  | 'maxLevel'
  | 'castLevel'
  | 'swapOf'
  | 'choice'
  | 'spells'
  | 'spell'
  | GrantField
  | StepFields<'steps'>
  | ValueFields<typeof VALUE_PREFIX>
  | PlayField
  | CreatureFormField;

export type EffectFormIssues = Partial<Record<EffectField, FieldIssue>>;

// `refused`: every field parsed but the effect schema still refuses it, which no field can show.
type EffectFormResult = { ok: true; effect: Effect } | { ok: false; issues: EffectFormIssues; refused: boolean };

function blankCasts(): ValueForm {
  return { ...blankValueForm(), fixed: '1' };
}

// A spell the class casts with its own ability is always prepared at first, as domain spells are.
export function blankGrantForm(spell: string, ability: FormOf<'spells'>['ability']): SpellGrantForm {
  return {
    spell,
    from: '',
    prepared: ability === 'spellcasting' ? 'always' : 'known',
    freeCasts: false,
    casts: blankCasts(),
    recovery: blankRecoveryForm(),
    castLevel: '',
  };
}

function grantFormFrom(grant: SpellGrant): SpellGrantForm {
  const { freeCasts } = grant;
  return {
    spell: grant.spell,
    from: text(grant.from),
    prepared: grant.prepared,
    freeCasts: freeCasts !== undefined,
    casts: freeCasts === undefined ? blankCasts() : valueFormFrom(freeCasts.max),
    recovery: freeCasts === undefined ? blankRecoveryForm() : recoveryFormFrom(freeCasts.recovery),
    castLevel: text(freeCasts === undefined ? grant.castLevel : freeCasts.castLevel),
  };
}

const inClass = (type: EntryType | undefined) => type === 'class' || type === 'subclass';

// A class, a subclass and their features cast with the class's ability at first; other entries have no class to follow.
function firstSpellAbility(entryType: EntryType | undefined, featureOwner: EntryType | undefined): (typeof SPELLS_ABILITIES)[number] {
  return inClass(entryType) || (entryType === 'feature' && inClass(featureOwner)) ? 'spellcasting' : 'int';
}

function blankChooseForm(entryType: EntryType | undefined, featureOwner: EntryType | undefined): ChooseForm {
  return {
    kind: 'choose',
    id: null,
    idType: null,
    count: blankValueForm(),
    type: 'skill',
    anySkill: false,
    skills: [],
    expertiseFrom: 'proficient',
    toolFrom: 'list',
    toolCategory: 'artisan',
    tools: [],
    languageFrom: 'any',
    languages: [],
    weaponFrom: 'simple',
    weapons: [],
    abilityBonus: 1,
    anyAbility: true,
    abilities: [],
    distinct: true,
    featureFrom: entryType === 'feature' ? 'children' : 'childrenOf',
    parent: null,
    features: [],
    anyFeat: true,
    feats: [],
    sizes: [],
    spellFrom: 'class',
    spellList: '',
    minLevel: '',
    maxLevel: '',
    schools: [],
    ritual: false,
    spells: [],
    spellAbility: firstSpellAbility(entryType, featureOwner),
    freeCasts: false,
    casts: blankCasts(),
    recovery: blankRecoveryForm(),
    castLevel: '',
    swap: '',
  };
}

// `entryType`: the entry the effect is on, where a choice of features offers its own options first. `featureOwner`: the
// type of the entry that owns it, when it is a feature.
export function blankEffectForm(kind: EffectChoice, entryType?: EntryType, featureOwner?: EntryType): EffectForm {
  const from = '';
  switch (kind) {
    case 'proficiency':
      return {
        kind,
        from,
        type: 'skill',
        skill: SKILL_IDS[0] ?? 'acrobatics',
        expertise: false,
        ability: ABILITIES[0],
        armor: ARMOR_CLASSES[0],
        weaponKind: WEAPON_CLASSES[0],
        weapon: null,
        tool: null,
        language: null,
      };
    case 'abilityBonus':
      return { kind, from, ability: ABILITIES[0], bonus: '', max: '' };
    case 'abilityMinimum':
      return { kind, from, ability: ABILITIES[0], value: '' };
    case 'speed':
      return { kind, from, mode: 'walk', how: 'set', set: '', amount: blankValueForm(), when: '', state: blankReference() };
    case 'sense':
      return { kind, from, sense: SENSES[0], range: '', bonus: '', state: blankReference() };
    case 'resistance':
      return { kind, from, damage: '', when: '', state: blankReference() };
    case 'immunity':
      return { kind, from, to: '', when: '', state: blankReference() };
    case 'feature':
      return { kind, from, feature: null };
    case 'note':
      return { kind, from, label: '', steps: [firstStep()], line: '', state: blankReference() };
    case 'armorClass':
      return { kind, from, base: '10', add: ['dex'], shield: true, when: 'noArmor' };
    case 'criticalRange':
      return { kind, from, min: '' };
    case 'criticalDice':
      return { kind, from, count: blankValueForm() };
    case 'hitDieMinimum':
    case 'maxHealingDice':
      return { kind, from };
    case 'quietArmor':
      return { kind, from, category: 'medium' };
    case 'spells':
      return { kind, from, ability: firstSpellAbility(entryType, featureOwner), grants: [] };
    case 'spellList':
      return { kind, from, spells: [], lists: [] };
    case SPELL_BONUS:
      return { ...blankBonusForm('cantripDamage'), from };
    case 'bonus':
    case 'resource':
    case 'state':
    case 'action':
    case 'stateChange':
    case 'naturalWeapon':
    case 'advantage':
    case 'disadvantage':
      return { ...blankPlayForm(kind), from };
    case 'ignoresResistance':
      return { kind, from, damage: '' };
    case 'choose':
      return { ...blankChooseForm(entryType, featureOwner), from };
    case 'swap':
      return { kind, from, target: 'choice', owner: null, choice: null, at: 'eachLevel', group: null };
    case 'companion':
    case 'creatureRule':
      return { ...blankCreatureForm(kind), from };
  }
}

function isSpellSchool(school: string): school is SpellSchool {
  return SPELL_SCHOOLS.some((candidate) => candidate === school);
}

function specForm(of: ChoiceSpec, blank: ChooseForm): ChooseForm {
  const form = { ...blank, type: of.type };
  switch (of.type) {
    case 'skill':
      return of.from === 'any' ? { ...form, anySkill: true } : { ...form, skills: [...of.from] };
    case 'expertise':
      return of.from === 'proficient'
        ? form
        : {
            ...form,
            expertiseFrom: 'list',
            skills: of.from.flatMap((option) => (typeof option === 'string' ? [option] : [])),
            tools: of.from.flatMap((option) => (typeof option === 'string' ? [] : [option.tool])),
          };
    case 'tool':
      return Array.isArray(of.from) ? { ...form, tools: [...of.from] } : { ...form, toolFrom: 'category', toolCategory: of.from.category };
    case 'language':
      return Array.isArray(of.from)
        ? { ...form, languageFrom: 'list', languages: [...of.from] }
        : { ...form, languageFrom: of.from === 'any' ? 'any' : of.from.kind };
    case 'weapon':
      return Array.isArray(of.from) ? { ...form, weaponFrom: 'list', weapons: [...of.from] } : { ...form, weaponFrom: of.from };
    case 'ability':
      return {
        ...form,
        abilityBonus: of.bonus,
        distinct: of.distinct,
        ...(of.from === 'any' ? { anyAbility: true } : { anyAbility: false, abilities: [...of.from] }),
      };
    case 'feature':
      return Array.isArray(of.from)
        ? { ...form, featureFrom: 'list', features: [...of.from] }
        : of.from === 'children'
          ? { ...form, featureFrom: 'children' }
          : { ...form, featureFrom: 'childrenOf', parent: of.from.childrenOf };
    case 'feat':
      return of.from === 'any' ? form : { ...form, anyFeat: false, feats: [...of.from] };
    case 'size':
      return { ...form, sizes: [...of.from] };
    case 'spell': {
      const casting = {
        ...form,
        spellAbility: of.ability,
        ...(of.freeCasts === undefined
          ? {}
          : {
              freeCasts: true,
              casts: valueFormFrom(of.freeCasts.max),
              recovery: recoveryFormFrom(of.freeCasts.recovery),
              castLevel: text(of.freeCasts.castLevel),
            }),
      };
      return Array.isArray(of.from)
        ? { ...casting, spellFrom: 'list', spells: [...of.from] }
        : {
            ...casting,
            spellList: of.from.list ?? '',
            minLevel: text(of.from.minLevel),
            maxLevel: String(of.from.maxLevel),
            schools: (of.from.school ?? []).filter(isSpellSchool),
            ritual: of.from.ritual === true,
          };
    }
  }
}

function proficiencyFormFrom(effect: Extract<Effect, { kind: 'proficiency' }>, from: string): EffectForm {
  const blank = blankEffectForm('proficiency');
  if (blank.kind !== 'proficiency') {
    throw new Error('A blank proficiency form is a proficiency form.');
  }
  const form = { ...blank, from, type: effect.type };
  switch (effect.type) {
    case 'skill':
      return { ...form, skill: effect.skill, expertise: effect.level === 'expertise' };
    case 'save':
      return { ...form, ability: effect.ability };
    case 'armor':
      return { ...form, armor: effect.armor };
    case 'weapon': {
      const weaponClass = WEAPON_CLASSES.find((candidate) => candidate === effect.weapon);
      return weaponClass === undefined ? { ...form, weaponKind: 'item', weapon: effect.weapon } : { ...form, weaponKind: weaponClass };
    }
    case 'tool':
      return { ...form, tool: effect.tool };
    case 'language':
      return { ...form, language: effect.language };
  }
}

// `entryType` and `featureOwner`: the entry the effect is on, as for a blank form.
export function effectFormFrom(effect: Effect, entryType?: EntryType, featureOwner?: EntryType): EffectForm {
  const from = text(effect.from);
  switch (effect.kind) {
    case 'proficiency':
      return proficiencyFormFrom(effect, from);
    case 'abilityBonus':
      return { kind: 'abilityBonus', from, ability: effect.ability, bonus: String(effect.bonus), max: text(effect.max) };
    case 'abilityMinimum':
      return { kind: 'abilityMinimum', from, ability: effect.ability, value: String(effect.value) };
    case 'speed':
      return {
        kind: 'speed',
        from,
        mode: effect.mode,
        how: effect.set === 'walk' ? 'walk' : effect.set === undefined ? 'bonus' : 'set',
        set: typeof effect.set === 'number' ? String(effect.set) : '',
        amount: effect.bonus === undefined ? blankValueForm() : valueFormFrom(effect.bonus),
        when: whenFormOf(effect.when),
        state: referenceFormFrom(effect.state),
      };
    case 'sense':
      return { kind: 'sense', from, sense: effect.sense, range: String(effect.range), bonus: text(effect.bonus), state: referenceFormFrom(effect.state) };
    case 'resistance':
      return { kind: 'resistance', from, damage: effect.damage, when: whenFormOf(effect.when), state: referenceFormFrom(effect.state) };
    case 'immunity':
      return { kind: 'immunity', from, to: effect.to, when: whenFormOf(effect.when), state: referenceFormFrom(effect.state) };
    case 'feature':
      return { kind: 'feature', from, feature: effect.feature };
    case 'note':
      return {
        kind: 'note',
        from,
        label: effect.label,
        steps: stepForms(stepsFromTable(effect.perLevel, ''), (value) => value),
        line: effect.line ?? '',
        state: referenceFormFrom(effect.state),
      };
    case 'armorClass':
      return { kind: 'armorClass', from, base: String(effect.base), add: [...effect.add], shield: effect.shield, when: effect.when };
    case 'criticalRange':
      return { kind: 'criticalRange', from, min: String(effect.min) };
    case 'criticalDice':
      return { kind: 'criticalDice', from, count: valueFormFrom(effect.count) };
    case 'hitDieMinimum':
    case 'maxHealingDice':
      return { kind: effect.kind, from };
    case 'quietArmor':
      return { kind: 'quietArmor', from, category: effect.category };
    case 'spells':
      return { kind: 'spells', from, ability: effect.ability, grants: effect.spells.map(grantFormFrom) };
    case 'spellList':
      return { kind: 'spellList', from, spells: [...(effect.spells ?? [])], lists: [...(effect.lists ?? [])] };
    case 'ignoresResistance':
      return { kind: 'ignoresResistance', from, damage: effect.damage };
    case 'choose':
      return {
        ...specForm(effect.of, blankChooseForm(entryType, featureOwner)),
        from,
        id: effect.id,
        idType: effect.of.type,
        count: valueFormFrom(effect.count),
        swap: effect.swap ?? '',
      };
    case 'swap': {
      const [owner = '', choice = ''] = effect.of.split('#');
      return {
        kind: 'swap',
        from,
        ...(effect.of === SWAP_CANTRIPS ? { target: 'cantrips', owner: null, choice: null } : { target: 'choice', owner, choice }),
        at: effect.at,
        group: effect.group ?? null,
      };
    }
    case 'bonus':
    case 'resource':
    case 'state':
    case 'action':
    case 'stateChange':
    case 'naturalWeapon':
    case 'advantage':
    case 'disadvantage':
      return { ...playFormFrom(effect), from };
    case 'companion':
    case 'creatureRule':
      return { ...creatureFormFrom(effect), from };
  }
}

function proficiencyOf(form: FormOf<'proficiency'>, issues: Issues): Effect | undefined {
  switch (form.type) {
    case 'skill':
      return { kind: 'proficiency', type: 'skill', skill: form.skill, ...(form.expertise ? { level: 'expertise' as const } : {}) };
    case 'save':
      return { kind: 'proficiency', type: 'save', ability: form.ability };
    case 'armor':
      return { kind: 'proficiency', type: 'armor', armor: form.armor };
    case 'weapon': {
      const weapon = form.weaponKind === 'item' ? picked('weapon', form.weapon, issues) : form.weaponKind;
      return weapon === undefined ? undefined : { kind: 'proficiency', type: 'weapon', weapon };
    }
    case 'tool': {
      const tool = picked('tool', form.tool, issues);
      return tool === undefined ? undefined : { kind: 'proficiency', type: 'tool', tool };
    }
    case 'language': {
      const language = picked('language', form.language, issues);
      return language === undefined ? undefined : { kind: 'proficiency', type: 'language', language };
    }
  }
}

function speedOf(form: FormOf<'speed'>, issues: Issues): Effect | undefined {
  const bound = stateReferenceOf(form.state, issues);
  switch (form.how) {
    case 'set': {
      const set = fieldOf('set', parseNumberField(form.set, GEAR_LIMITS.feet), issues);
      return set === undefined ? undefined : { kind: 'speed', mode: form.mode, set, ...bound };
    }
    case 'walk':
      if (form.mode === 'walk') {
        issues.how = { kind: 'walkItself' };
        return undefined;
      }
      return { kind: 'speed', mode: form.mode, set: 'walk', ...bound };
    case 'bonus': {
      const bonus = parseValueForm(form.amount, VALUE_PREFIX);
      if (!bonus.ok) {
        Object.assign(issues, bonus.issues);
        return undefined;
      }
      return { kind: 'speed', mode: form.mode, bonus: bonus.value, ...withOptional('when', form.when === '' ? null : form.when), ...bound };
    }
  }
}

// Free casts from their own fields; `castLevel` is parsed by whoever holds it.
function parseFreeCasts(form: FreeCastsForm, prefix: FreeCastsPrefix, castLevel: number | null, issues: Issues): FreeCasts | undefined {
  const max = valueInto(form.casts, castsOf(prefix), issues);
  const recovery = recoveryInto(form.recovery, prefix, issues);
  return max !== undefined && recovery !== undefined ? { max, recovery, ...withOptional('castLevel', castLevel) } : undefined;
}

const NO_CHOICE_IDS: ChoiceIds = { taken: [], style: 'entry', saved: [] };

// A spell's level by its slug, or null when the library has no such spell.
export type SpellLevelOf = (slug: string) => number | null;
const NO_SPELL_LEVELS: SpellLevelOf = () => null;

// The level of the first spell by each slug, as the library resolves a slug.
export function spellLevelsIn(entries: readonly LibraryEntry[]): SpellLevelOf {
  const levels = new Map<string, number>();
  for (const entry of entries) {
    const slug = slugOf(entry);
    if (entry.type === 'spell' && !levels.has(slug)) {
      levels.set(slug, entry.entry.level);
    }
  }
  return (slug) => levels.get(slug) ?? null;
}

function options<T>(values: readonly T[], issues: Issues): T[] | undefined {
  if (values.length === 0) {
    issues.options = { kind: 'noOptions' };
    return undefined;
  }
  if (values.length > PACK_LIMITS.choiceOptionsMax) {
    issues.options = { kind: 'tooMany', max: PACK_LIMITS.choiceOptionsMax };
    return undefined;
  }
  return [...values];
}

// A spell choice's free casts are cast at the list's highest level or above.
// The highest level a spell choice offers: its list's bound, or the highest of its listed spells the library knows.
function highestLevel(form: ChooseForm, spellLevel: SpellLevelOf): number | null {
  if (form.spellFrom === 'class') {
    const max = parseNumberField(form.maxLevel, PLAY_LIMITS.spellLevel);
    return max.ok ? max.value : null;
  }
  const levels = form.spells.flatMap((spell) => spellLevel(spell) ?? []);
  return levels.length === 0 ? null : Math.max(...levels);
}

function choiceFreeCastsOf(form: ChooseForm, issues: Issues, spellLevel: SpellLevelOf): FreeCasts | null | undefined {
  if (!form.freeCasts) {
    return null;
  }
  const castLevel = fieldOf('castLevel', optionalNumber(form.castLevel, SLOT_LEVEL), issues);
  const highest = highestLevel(form, spellLevel);
  if (castLevel !== undefined && castLevel !== null && highest !== null && castLevel < highest) {
    issues.castLevel = { kind: 'range', min: Math.max(highest, SLOT_LEVEL.min), max: SLOT_LEVEL.max };
  }
  const freeCasts = parseFreeCasts(form, CHOICE_CASTS, castLevel ?? null, issues);
  return castLevel === undefined || issues.castLevel !== undefined ? undefined : freeCasts;
}

function spellsFrom(form: ChooseForm, issues: Issues): Extract<ChoiceSpec, { type: 'spell' }>['from'] | undefined {
  if (form.spellFrom === 'list') {
    return options(form.spells, issues);
  }
  const maxLevel = fieldOf('maxLevel', parseNumberField(form.maxLevel, PLAY_LIMITS.spellLevel), issues);
  const minLevel = fieldOf('minLevel', optionalNumber(form.minLevel, PLAY_LIMITS.spellLevel), issues);
  if (maxLevel !== undefined && minLevel !== undefined && minLevel !== null && minLevel > maxLevel) {
    issues.minLevel = { kind: 'range', min: PLAY_LIMITS.spellLevel.min, max: maxLevel };
    return undefined;
  }
  return maxLevel === undefined || minLevel === undefined
    ? undefined
    : {
        ...(form.spellList === '' ? {} : { list: form.spellList }),
        ...withOptional('minLevel', minLevel),
        maxLevel,
        ...(form.schools.length === 0 ? {} : { school: [...form.schools] }),
        ...(form.ritual ? { ritual: true } : {}),
      };
}

function specOf(form: ChooseForm, issues: Issues, spellLevel: SpellLevelOf): ChoiceSpec | undefined {
  const listed = <T,>(values: readonly T[], spec: (from: T[]) => ChoiceSpec): ChoiceSpec | undefined => {
    const from = options(values, issues);
    return from === undefined ? undefined : spec(from);
  };
  switch (form.type) {
    case 'skill':
      return form.anySkill ? { type: 'skill', from: 'any' } : listed(form.skills, (from) => ({ type: 'skill', from }));
    case 'expertise':
      return form.expertiseFrom === 'proficient'
        ? { type: 'expertise', from: 'proficient' }
        : listed([...form.skills, ...form.tools.map((tool) => ({ tool }))], (from) => ({ type: 'expertise', from }));
    case 'tool':
      return form.toolFrom === 'category'
        ? { type: 'tool', from: { category: form.toolCategory } }
        : listed(form.tools, (from) => ({ type: 'tool', from }));
    case 'language':
      return form.languageFrom === 'list'
        ? listed(form.languages, (from) => ({ type: 'language', from }))
        : { type: 'language', from: form.languageFrom === 'any' ? 'any' : { kind: form.languageFrom } };
    case 'weapon':
      return form.weaponFrom === 'list' ? listed(form.weapons, (from) => ({ type: 'weapon', from })) : { type: 'weapon', from: form.weaponFrom };
    case 'ability': {
      const spec = { type: 'ability', bonus: form.abilityBonus, distinct: form.distinct } as const;
      return form.anyAbility ? { ...spec, from: 'any' } : listed(form.abilities, (from) => ({ ...spec, from }));
    }
    case 'feature': {
      if (form.featureFrom === 'children') {
        return { type: 'feature', from: 'children' };
      }
      if (form.featureFrom === 'list') {
        return listed(form.features, (from) => ({ type: 'feature', from }));
      }
      const parent = picked('parent', form.parent, issues);
      return parent === undefined ? undefined : { type: 'feature', from: { childrenOf: parent } };
    }
    case 'feat':
      return form.anyFeat ? { type: 'feat', from: 'any' } : listed(form.feats, (from) => ({ type: 'feat', from }));
    case 'size':
      return listed(form.sizes, (from) => ({ type: 'size', from }));
    case 'spell': {
      const from = spellsFrom(form, issues);
      const freeCasts = choiceFreeCastsOf(form, issues, spellLevel);
      return from === undefined || freeCasts === undefined
        ? undefined
        : { type: 'spell', from, prepared: 'known', ability: form.spellAbility, ...withOptional('freeCasts', freeCasts) };
    }
  }
}

// How many options a choice offers, or null when it is open (any skill) or may take one option twice.
function offeredCount(spec: ChoiceSpec): number | null {
  if (spec.type === 'ability' && !spec.distinct) {
    return null;
  }
  return Array.isArray(spec.from) ? spec.from.length : null;
}

// The most picks a fixed or by-level count reaches, or null when it follows the character.
function mostPicks(count: Value): number | null {
  switch (count.kind) {
    case 'fixed':
      return count.value;
    case 'perLevel':
      return Math.max(...count.values);
    default:
      return null;
  }
}

function chooseOf(form: ChooseForm, issues: Issues, ids: ChoiceIds, spellLevel: SpellLevelOf): Effect | undefined {
  const count = parseValueForm(form.count, VALUE_PREFIX);
  if (!count.ok) {
    Object.assign(issues, count.issues);
  } else if (count.value.kind === 'fixed' && count.value.value === 0) {
    issues[`${VALUE_PREFIX}.fixed`] = { kind: 'notZero' };
  }
  const spec = specOf(form, issues, spellLevel);
  if (spec === undefined || !count.ok) {
    return undefined;
  }
  const offered = offeredCount(spec);
  const most = mostPicks(count.value);
  if (most !== null && offered !== null && offered < most) {
    issues.options = { kind: 'fewerOptions' };
  }
  // A choice new since the last save takes a fresh id when its type changes, so the id keeps naming its type.
  const keep = form.id !== null && (ids.saved.includes(form.id) || form.type === form.idType);
  return {
    kind: 'choose',
    id: keep && form.id !== null ? form.id : freeChoiceId(choiceIdBase(form.type, ids.style), ids.taken),
    count: count.value,
    of: spec,
    ...withOptional('swap', form.swap === '' ? null : form.swap),
  };
}

function swapOf(form: SwapForm, issues: Issues): Effect | undefined {
  const group = withOptional('group', form.group);
  if (form.target === 'cantrips') {
    return { kind: 'swap', of: SWAP_CANTRIPS, at: form.at, ...group };
  }
  const owner = picked('swapOf', form.owner, issues);
  const choice = owner === undefined ? undefined : picked('choice', form.choice, issues);
  return owner === undefined || choice === undefined ? undefined : { kind: 'swap', of: `${owner}#${choice}`, at: form.at, ...group };
}

function grantOf(row: SpellGrantForm, index: number, issues: Issues): SpellGrant | undefined {
  const from = fieldOf(grantField(index, 'from'), optionalNumber(row.from, FEATURE_LEVEL), issues);
  const castLevel = fieldOf(grantField(index, 'castLevel'), optionalNumber(row.castLevel, SLOT_LEVEL), issues);
  const freeCasts = row.freeCasts ? parseFreeCasts(row, grantPrefix(index), castLevel ?? null, issues) : undefined;
  if (from === undefined || castLevel === undefined || (row.freeCasts && freeCasts === undefined)) {
    return undefined;
  }
  return {
    spell: row.spell,
    ...withOptional('from', from),
    prepared: row.prepared,
    ...withOptional('freeCasts', freeCasts),
    ...(row.freeCasts ? {} : withOptional('castLevel', castLevel)),
  };
}

function spellsOf(form: FormOf<'spells'>, issues: Issues): Effect | undefined {
  if (form.grants.length === 0) {
    issues.spells = { kind: 'notPicked' };
    return undefined;
  }
  const grants = form.grants.map((row, index) => grantOf(row, index, issues));
  const parsed = grants.filter((grant) => grant !== undefined);
  return parsed.length < grants.length ? undefined : { kind: 'spells', ability: form.ability, spells: parsed };
}

function spellListOf(form: FormOf<'spellList'>, issues: Issues): Effect | undefined {
  if (form.spells.length === 0 && form.lists.length === 0) {
    issues.spells = { kind: 'notPicked' };
    return undefined;
  }
  return {
    kind: 'spellList',
    ...(form.spells.length === 0 ? {} : { spells: [...form.spells] }),
    ...(form.lists.length === 0 ? {} : { lists: [...form.lists] }),
  };
}

function effectOf(form: EffectForm, issues: Issues, ids: ChoiceIds, spellLevel: SpellLevelOf): Effect | undefined {
  const when = whenOf;
  switch (form.kind) {
    case 'proficiency':
      return proficiencyOf(form, issues);
    case 'abilityBonus': {
      const bonus = fieldOf('bonus', parseBonusField(form.bonus, EFFECT_LIMITS.abilityBonus), issues);
      const max = fieldOf('max', optionalNumber(form.max, CHARACTER_LIMITS.abilityScore), issues);
      if (bonus === 0) {
        issues.bonus = { kind: 'notZero' };
      }
      return bonus === undefined || bonus === 0 ? undefined : { kind: 'abilityBonus', ability: form.ability, bonus, ...withOptional('max', max) };
    }
    case 'abilityMinimum': {
      const value = fieldOf('value', parseNumberField(form.value, CHARACTER_LIMITS.abilityScore), issues);
      return value === undefined ? undefined : { kind: 'abilityMinimum', ability: form.ability, value };
    }
    case 'speed':
      return speedOf(form, issues);
    case 'sense': {
      const range = fieldOf('range', parseNumberField(form.range, EFFECT_LIMITS.senseRange), issues);
      const bonus = fieldOf('senseBonus', optionalNumber(form.bonus, EFFECT_LIMITS.senseRange), issues);
      return range === undefined
        ? undefined
        : { kind: 'sense', sense: form.sense, range, ...withOptional('bonus', bonus), ...stateReferenceOf(form.state, issues) };
    }
    case 'resistance': {
      const damage = fieldOf('damage', name(form.damage), issues);
      return damage === undefined ? undefined : { kind: 'resistance', damage, ...when(form.when), ...stateReferenceOf(form.state, issues) };
    }
    case 'immunity': {
      const to = fieldOf('to', name(form.to), issues);
      return to === undefined ? undefined : { kind: 'immunity', to, ...when(form.when), ...stateReferenceOf(form.state, issues) };
    }
    case 'feature': {
      const feature = picked('feature', form.feature, issues);
      return feature === undefined ? undefined : { kind: 'feature', feature };
    }
    case 'note': {
      const label = fieldOf('label', name(form.label), issues);
      const state = stateReferenceOf(form.state, issues);
      const steps = parseSteps(form.steps, 'steps', shortText);
      if (!steps.ok) {
        Object.assign(issues, steps.issues);
        return undefined;
      }
      const first = [...steps.value].sort((a, b) => a.level - b.level)[0]?.value ?? '';
      return label === undefined
        ? undefined
        : { kind: 'note', label, perLevel: shortestTable(tableFromSteps(steps.value, first)), ...withOptional('line', form.line === '' ? null : form.line), ...state };
    }
    case 'armorClass': {
      const base = fieldOf('base', parseNumberField(form.base, GEAR_LIMITS.armorClassBase), issues);
      const add = ABILITIES.filter((ability) => form.add.includes(ability));
      // Without a shield the formula's shield flag means nothing, so it is stored off.
      const shield = form.when !== 'noArmorNoShield' && form.shield;
      return base === undefined ? undefined : { kind: 'armorClass', base, add, shield, when: form.when };
    }
    case 'criticalRange': {
      const min = fieldOf('min', parseNumberField(form.min, EFFECT_LIMITS.criticalRange), issues);
      return min === undefined ? undefined : { kind: 'criticalRange', min };
    }
    case 'criticalDice': {
      const count = valueInto(form.count, VALUE_PREFIX, issues);
      return count === undefined ? undefined : { kind: 'criticalDice', count };
    }
    case 'hitDieMinimum':
    case 'maxHealingDice':
      return { kind: form.kind };
    case 'quietArmor':
      return { kind: 'quietArmor', category: form.category };
    case 'spells':
      return spellsOf(form, issues);
    case 'spellList':
      return spellListOf(form, issues);
    case 'ignoresResistance': {
      const damage = fieldOf('damage', name(form.damage), issues);
      return damage === undefined ? undefined : { kind: 'ignoresResistance', damage, on: 'spells' };
    }
    case 'choose':
      return chooseOf(form, issues, ids, spellLevel);
    case 'swap':
      return swapOf(form, issues);
    case 'bonus':
    case 'resource':
    case 'state':
    case 'action':
    case 'stateChange':
    case 'naturalWeapon':
    case 'advantage':
    case 'disadvantage':
      return playEffectOf(form, issues, ids);
    case 'companion':
    case 'creatureRule':
      return creatureEffectOf(form, issues, ids);
  }
}

// A note's table drops the values that only repeat the last, as a table's last value holds for every level after.
function shortestTable<T>(table: readonly T[]): T[] {
  let length = table.length;
  while (length > 1 && table[length - 1] === table[length - 2]) {
    length -= 1;
  }
  return table.slice(0, length);
}

// The pack schema has the last word, so a parsed effect always fits a pack. `ids`: what a new choice's, resource's or
// state's id must avoid.
// `spellLevel`: the library's spell levels, which a choice of listed spells checks its free casts' level against.
export function parseEffectForm(form: EffectForm, ids: ChoiceIds = NO_CHOICE_IDS, spellLevel: SpellLevelOf = NO_SPELL_LEVELS): EffectFormResult {
  const issues: Issues = {};
  const from = fieldOf('from', optionalNumber(form.from, FEATURE_LEVEL), issues);
  const effect = effectOf(form, issues, ids, spellLevel);
  if (Object.keys(issues).length > 0 || effect === undefined) {
    return { ok: false, issues, refused: false };
  }
  const withFrom: Effect = from === null || from === undefined ? effect : { ...effect, from };
  return effectSchema.safeParse(withFrom).success ? { ok: true, effect: withFrom } : { ok: false, issues: {}, refused: true };
}

// A row's own field, then the ones under its More.
export function grantFields(row: SpellGrantForm, index: number): EffectField[] {
  return [
    grantField(index, 'from'),
    ...(row.freeCasts ? freeCastsFields(row, grantPrefix(index)) : []),
    grantField(index, 'castLevel'),
  ];
}

// How many free casts, then when they come back.
export function freeCastsFields(form: FreeCastsForm, prefix: FreeCastsPrefix): EffectField[] {
  return [...valueFields(form.casts, castsOf(prefix)), recoveryField(prefix, 'amount'), recoveryField(prefix, 'shortRestAmount')];
}

function chooseFields(form: ChooseForm): EffectField[] {
  const spell = form.type === 'spell';
  return [
    ...valueFields(form.count, VALUE_PREFIX),
    'parent',
    'options',
    ...(spell && form.spellFrom === 'class' ? (['minLevel', 'maxLevel'] as const) : []),
    ...(spell && form.freeCasts ? freeCastsFields(form, CHOICE_CASTS) : []),
  ];
}

// The fields with an issue at or under `prefix`, to clear when the part of the form holding them changes shape.
export function fieldsUnder(issues: EffectFormIssues, prefix: string): EffectField[] {
  return (Object.keys(issues) as EffectField[]).filter((field) => field === prefix || field.startsWith(`${prefix}.`));
}

const STATE_FIELDS = referenceFields('state');

// The fields in the order the form shows them, and those of them under More, so the first one with an issue takes focus
// and opens More when it is there.
function formFields(form: EffectForm): { own: EffectField[]; more: EffectField[] } {
  const own = ((): EffectField[] => {
    switch (form.kind) {
      case 'proficiency':
        return ['weapon', 'tool', 'language'];
      case 'abilityBonus':
        return ['bonus'];
      case 'abilityMinimum':
        return ['value'];
      case 'speed':
        return ['how', 'set', ...valueFields(form.amount, VALUE_PREFIX), ...STATE_FIELDS];
      case 'sense':
        return ['range', ...STATE_FIELDS];
      case 'resistance':
        return ['damage', ...STATE_FIELDS];
      case 'ignoresResistance':
        return ['damage'];
      case 'immunity':
        return ['to', ...STATE_FIELDS];
      case 'feature':
        return ['feature'];
      case 'note':
        return ['label', ...stepFields('steps', form.steps), ...STATE_FIELDS];
      case 'armorClass':
        return ['base'];
      case 'criticalRange':
        return ['min'];
      case 'criticalDice':
        return valueFields(form.count, VALUE_PREFIX);
      case 'spells':
        return [...form.grants.flatMap(grantFields), 'spells'];
      case 'spellList':
        return ['spells'];
      case 'hitDieMinimum':
      case 'maxHealingDice':
      case 'quietArmor':
        return [];
      case 'choose':
        return chooseFields(form);
      case 'swap':
        return ['swapOf', 'choice'];
      case 'bonus':
      case 'resource':
      case 'state':
      case 'action':
      case 'stateChange':
      case 'naturalWeapon':
      case 'advantage':
      case 'disadvantage':
        return playFormFields(form).own;
      case 'companion':
      case 'creatureRule':
        return creatureFormFields(form).own;
    }
  })();
  const more = ((): EffectField[] => {
    switch (form.kind) {
      case 'abilityBonus':
        return ['max'];
      case 'sense':
        return ['senseBonus'];
      case 'choose':
        return ['castLevel'];
      case 'bonus':
      case 'resource':
      case 'state':
      case 'action':
      case 'stateChange':
      case 'naturalWeapon':
      case 'advantage':
      case 'disadvantage':
        return playFormFields(form).more;
      case 'companion':
      case 'creatureRule':
        return creatureFormFields(form).more;
      default:
        return [];
    }
  })();
  return { own, more: [...more, 'from'] };
}

export function effectFormFields(form: EffectForm): EffectField[] {
  const { own, more } = formFields(form);
  return [...own, ...more];
}

export function effectMoreFields(form: EffectForm): EffectField[] {
  return formFields(form).more;
}

function kindMoreFilled(form: EffectForm): boolean {
  switch (form.kind) {
    case 'abilityBonus':
      return form.max.trim() !== '';
    case 'sense':
      return form.bonus.trim() !== '';
    case 'choose':
      return form.swap !== '' || (form.type === 'spell' && form.freeCasts && form.castLevel.trim() !== '');
    case 'swap':
      return form.group !== null;
    case 'bonus':
    case 'resource':
    case 'state':
    case 'action':
    case 'stateChange':
    case 'naturalWeapon':
    case 'advantage':
    case 'disadvantage':
      return playMoreFilled(form);
    case 'companion':
    case 'creatureRule':
      return creatureMoreFilled(form);
    default:
      return false;
  }
}

// The rare fields under More: open at first when one of them holds a value.
export function moreFilled(form: EffectForm): boolean {
  return form.from.trim() !== '' || kindMoreFilled(form);
}

export function grantMoreFilled(row: SpellGrantForm): boolean {
  return row.freeCasts || row.castLevel.trim() !== '';
}

// The issues of free casts' or a resource's recovery, by the recovery form's own fields.
export function recoveryIssuesUnder(issues: EffectFormIssues, prefix: FreeCastsPrefix | RecoveryPrefix): RecoveryFormIssues {
  return Object.fromEntries(
    RECOVERY_FORM_TEXT_FIELDS.flatMap((field) => {
      const issue = issues[`${prefix}.${field}` as EffectField];
      return issue === undefined ? [] : [[field, issue]];
    }),
  );
}

// The checks on the whole list an entry's Save makes, which no single effect form can. `others`: the entry's other
// effect lists (a class's proficiency grants), whose choice, resource and state ids share one space with these.
export function parseEffectList(effects: readonly Effect[], type: EntryType, others: readonly (readonly Effect[])[] = []): FieldResult<Effect[]> {
  const issue = effectsIssue(effects, type, others);
  return issue === null ? { ok: true, value: [...effects] } : { ok: false, issue };
}

const idKey = (effect: Effect) =>
  effect.kind === 'choose' || effect.kind === 'resource' || effect.kind === 'state' ? `${effect.kind}:${effect.id}` : effect.kind === 'companion' ? `state:${effect.id}` : null;

// Whether a choice, resource, state or companion (which shares the states' ids) of `effects` has an id another one of them or of `others` has too.
function idShared(effects: readonly Effect[], others: readonly (readonly Effect[])[]): boolean {
  const keys = [...effects, ...others.flat()].map(idKey);
  return effects.some((effect) => {
    const key = idKey(effect);
    return key !== null && keys.filter((other) => other === key).length > 1;
  });
}

function effectsIssue(effects: readonly Effect[], type: EntryType, others: readonly (readonly Effect[])[]): FieldIssue | null {
  if (effects.length > PACK_LIMITS.effectsMax) {
    return { kind: 'tooMany', max: PACK_LIMITS.effectsMax };
  }
  if (idShared(effects, others)) {
    return { kind: 'effectIds' };
  }
  if (type === 'magic-item' && !noSharedResource({ effects })) {
    return { kind: 'sharedResource' };
  }
  if (loneSwapGroup(effects)) {
    return { kind: 'loneSwapGroup' };
  }
  return null;
}

// A swap group allows one replacement among two or more swaps of one entry, so a group of one means nothing.
function loneSwapGroup(effects: readonly Effect[]): boolean {
  const groups = effects.flatMap((effect) => (effect.kind === 'swap' && effect.group !== undefined ? [effect.group] : []));
  return groups.some((group) => groups.filter((other) => other === group).length === 1);
}
