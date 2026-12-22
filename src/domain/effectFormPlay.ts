import { ABILITIES, type Ability } from '@/rules/abilities';
import { SKILL_IDS, type SkillId } from '@/rules/skills';
import { parseNumberField } from './characterInput';
import { freeChoiceId, idFromName, type ChoiceIds } from './choiceIds';
import {
  blankCreatureFilterForm,
  creatureFilterFields,
  creatureFilterFormFrom,
  creatureFilterOf,
  type CreatureFilterField,
  type CreatureFilterForm,
} from './creatureFilterForm';
import {
  BONUS_TARGETS,
  MADE_FOR_WHEN,
  MARTIAL_ARTS_DICE,
  type ActionType,
  type AdvantageKind,
  type AdvantageOn,
  type BonusTarget,
  type Effect,
  type FeatureChoiceFrom,
  type Regain,
  type SlotKind,
  type StateEnd,
  type StatePick,
  type WeaponScope,
} from './effects';
import {
  blankValueForm,
  fieldOf,
  name,
  optionalNumber,
  optionalText,
  picked,
  recoveryInto,
  requiredText,
  rule,
  valueFields,
  valueFormFrom,
  valueInto,
  VALUE_PREFIX,
  whenFormOf,
  whenOf,
  lineWhenOf,
  withOptional,
  text,
  shortText,
  type Issues,
  type ValueFields,
  type ValueForm,
  type WhenForm,
} from './effectFormParts';
import { PACK_LIMITS, SPELL_SCHOOLS, type SpellSchool } from './pack';
import { CREATURE_DICE_PATTERN, DICE_PATTERN, FEATURE_LEVEL, GEAR_LIMITS, LINE_SLOT, REGAIN_COUNT, ROLLED_DIE } from './packSchema';
import { PLAY_LIMITS, SPELL_LEVELS, type Recovery } from './play';
import { blankRecoveryForm, recoveryFormFrom, type RecoveryForm, type RecoveryFormTextField } from './resourceInput';

// A resource or state an effect names: none, one of the entry's own ("#id"), or one of another entry ("<slug>#id").
export const REFERENCE_KINDS = ['none', 'own', 'other'] as const;

export interface ReferenceForm {
  of: (typeof REFERENCE_KINDS)[number];
  owner: string | null;
  id: string | null;
}

export const SPELL_BONUS_TARGETS = ['cantripDamage', 'spellDamage', 'spellHealing'] as const satisfies readonly BonusTarget[];
export type SpellBonusTarget = (typeof SPELL_BONUS_TARGETS)[number];
export const ROLL_BONUS_TARGETS = BONUS_TARGETS.filter((to): to is Exclude<BonusTarget, SpellBonusTarget> => !isSpellBonusTarget(to));
// The bonuses to a d20 roll whose proficiency the sheet checks, so "Not proficient in the roll" can hold.
export const PROFICIENCY_ROLLS = ['save', 'skill', 'initiative'] as const satisfies readonly BonusTarget[];
// The bonuses a weapon scope narrows; AC only to the item itself.
export const WEAPON_BONUS_TARGETS = ['attack', 'damage'] as const satisfies readonly BonusTarget[];
export const SPELL_DAMAGE_OF = ['spell', 'school'] as const;
export const BONUS_CHECKS = ['all', 'skill', 'ability'] as const;
export const FEATURE_FROMS = ['children', 'childrenOf', 'list'] as const;
export const PICK_CHANGES = ['never', 'always', 'level'] as const;
export const REGAIN_KINDS = ['none', 'slots', 'resource', 'fromSlot'] as const;
export const MAX_LEVEL_KINDS = ['none', 'value', 'rolled'] as const;
export const REGAIN_AMOUNTS = ['one', 'number', 'all'] as const;
export const MAGICAL_KINDS = ['no', 'always', 'level'] as const;
// What a state's pick offers: a feature's options, or creatures, which make the state a form.
export const PICK_KINDS = ['feature', 'creature'] as const;
// "Shares its uses with": a new pool keyed by the resource's own id, or that id numbered when the library has a pool by it.
export const SHARED_NEW = '#new';
// A state's pick whose id no other effect made: the books' ids for picking one of a feature's options and a form.
const PICK_IDS = { feature: 'option', creature: 'form' } as const satisfies Record<PickKind, string>;

export type SpellDamageOf = (typeof SPELL_DAMAGE_OF)[number];
type FeatureFrom = (typeof FEATURE_FROMS)[number];
type PickKind = (typeof PICK_KINDS)[number];

interface BonusForm {
  kind: 'bonus';
  to: BonusTarget;
  amount: ValueForm;
  weapon: WeaponScope | '';
  checks: (typeof BONUS_CHECKS)[number];
  skill: SkillId;
  ability: Ability;
  damageOf: SpellDamageOf;
  spell: string | null;
  school: SpellSchool;
  plusSpellLevel: boolean;
  when: WhenForm;
  state: ReferenceForm;
}

export interface RecoveryStepForm {
  level: string;
  recovery: RecoveryForm;
}

// `pool` with `poolStated`: a stored pool: false stays until the box is touched.
export interface ResourceForm {
  kind: 'resource';
  id: string | null;
  name: string;
  uses: ValueForm;
  recovery: RecoveryForm;
  pool: boolean;
  poolStated: boolean;
  sharedAs: string;
  recoveryFrom: RecoveryStepForm[];
}

interface StateForm {
  kind: 'state';
  id: string | null;
  name: string;
  lasts: string;
  when: WhenForm;
  unlessMadeFor: boolean;
  endsOn: StateEnd[];
  within: ReferenceForm;
  pick: boolean;
  pickId: string | null;
  pickKind: PickKind;
  pickCreatures: CreatureFilterForm;
  pickFrom: FeatureFrom;
  pickParent: string | null;
  pickFeatures: string[];
  change: (typeof PICK_CHANGES)[number];
  changeLevel: string;
}

export interface CostForm {
  resource: ReferenceForm;
  amount: string;
}

// `of` with `ofStated`: a stored "spell" stays until the select is touched.
export interface RegainForm {
  kind: (typeof REGAIN_KINDS)[number];
  of: SlotKind;
  ofStated: boolean;
  all: boolean;
  count: string;
  limitLevels: boolean;
  levels: ValueForm;
  maxLevel: (typeof MAX_LEVEL_KINDS)[number];
  maxValue: ValueForm;
  die: string;
  buy: boolean;
  price: ReferenceForm;
  prices: string;
  optional: boolean;
  resource: ReferenceForm;
  amount: (typeof REGAIN_AMOUNTS)[number];
  amountNumber: string;
  onInitiative: boolean;
  perLevel: string;
  afterShortRest: boolean;
}

// `amount` with `plus`: what the dice add.
export interface HealForm {
  dice: string;
  plus: boolean;
  amount: ValueForm;
  perSlotLevel: boolean;
}

// One row of costs is the line's `uses`, two or more its `costs`. `creatures` with `ownCreatures`: those the started
// form can be from this line. `slot`: the lowest slot level it spends, '' for none. `heal` with `heals`.
interface ActionForm {
  kind: 'action';
  type: ActionType;
  name: string;
  costs: CostForm[];
  starts: ReferenceForm;
  when: WhenForm;
  state: ReferenceForm;
  unlessState: ReferenceForm;
  regain: RegainForm;
  ownCreatures: boolean;
  creatures: CreatureFilterForm;
  bringsUp: ReferenceForm;
  slot: string;
  heals: boolean;
  heal: HealForm;
}

// `target`: always another entry's state. `drops`: names of that entry's lines.
interface StateChangeForm {
  kind: 'stateChange';
  target: ReferenceForm;
  lasts: string;
  drops: string[];
}

interface NaturalWeaponForm {
  kind: 'naturalWeapon';
  name: string;
  martialArts: boolean;
  dice: string;
  damageType: string;
  abilities: Ability[];
  reach: string;
  proficient: boolean;
  proficientStated: boolean;
  magical: (typeof MAGICAL_KINDS)[number];
  magicalStated: boolean;
  magicalLevel: string;
  unarmed: boolean;
  state: ReferenceForm;
}

// One shape per kind, so each kind finds its own form.
type AdvantageForm = { [K in AdvantageKind]: { kind: K } & MarkerForm }[AdvantageKind];

interface MarkerForm {
  on: AdvantageOn;
  ability: Ability | '';
  skill: SkillId;
  weapon: WeaponScope | '';
  against: string;
  when: WhenForm;
  state: ReferenceForm;
}

export type PlayForm = BonusForm | ResourceForm | StateForm | ActionForm | StateChangeForm | NaturalWeaponForm | AdvantageForm;

export type ReferencePrefix = 'starts' | 'state' | 'unlessState' | 'target' | 'within' | 'regainResource' | 'price' | 'on' | 'bringsUp' | `costs.${string}`;
export type ReferenceField = ReferencePrefix | `${ReferencePrefix}.entry`;
export type RecoveryPrefix = 'recovery' | `recoveryFrom.${string}`;
export type RegainValuePrefix = 'regainLevels' | 'regainMax';
export const HEAL_PREFIX = 'healPlus';

export type PlayField =
  | 'name'
  | 'lasts'
  | 'dice'
  | 'damageType'
  | 'reach'
  | 'magicalLevel'
  | 'against'
  | 'recoveryFrom'
  | `recoveryFrom.${string}.level`
  | `${RecoveryPrefix}.${RecoveryFormTextField}`
  | ReferenceField
  | 'costs'
  | `costs.${string}.amount`
  | 'regain'
  | 'regainOf'
  | 'regainCount'
  | ValueFields<RegainValuePrefix>
  | ValueFields<typeof HEAL_PREFIX>
  | CreatureFilterField
  | 'ownCreatures'
  | 'slot'
  | 'heal'
  | 'healDice'
  | 'healPerSlotLevel'
  | 'regainDie'
  | 'prices'
  | 'regainAmount'
  | 'perLevel'
  | 'onInitiative'
  | 'afterShortRest'
  | 'pickParent'
  | 'pickOptions'
  | 'changeLevel';

type PlayFormField = PlayField | 'spell' | ValueFields<typeof VALUE_PREFIX>;

export function isSpellBonusTarget(target: BonusTarget): target is SpellBonusTarget {
  return SPELL_BONUS_TARGETS.some((spellTarget) => spellTarget === target);
}

// Spell healing never holds in a state, so a bonus that keeps one does not offer it unless it holds it already.
export function spellBonusTargets(form: Pick<BonusForm, 'state' | 'to'>): SpellBonusTarget[] {
  return SPELL_BONUS_TARGETS.filter((to) => to !== 'spellHealing' || form.state.of === 'none' || form.to === to);
}

export function blankReference(): ReferenceForm {
  return { of: 'none', owner: null, id: null };
}

function blankOtherReference(): ReferenceForm {
  return { of: 'other', owner: null, id: null };
}

export function referenceFormFrom(reference: string | undefined): ReferenceForm {
  if (reference === undefined) {
    return blankReference();
  }
  const at = reference.indexOf('#');
  const owner = at < 0 ? reference : reference.slice(0, at);
  const id = at < 0 ? '' : reference.slice(at + 1);
  return owner === '' ? { of: 'own', owner: null, id } : { of: 'other', owner, id };
}

function referenceEntryField<P extends ReferencePrefix>(prefix: P): `${P}.entry` {
  return `${prefix}.entry`;
}

// The reference, or null for none; a missing part sets its issue.
function referenceOf(form: ReferenceForm, field: ReferencePrefix, issues: Issues): string | null {
  switch (form.of) {
    case 'none':
      return null;
    case 'own':
      return picked(field, form.id, issues) === undefined ? null : `#${form.id ?? ''}`;
    case 'other': {
      const owner = picked(referenceEntryField(field), form.owner, issues);
      const id = owner === undefined ? undefined : picked(field, form.id, issues);
      return owner === undefined || id === undefined ? null : `${owner}#${id}`;
    }
  }
}

export function requiredReference(form: ReferenceForm, field: ReferencePrefix, issues: Issues): string | null {
  if (form.of === 'none') {
    issues[field] = { kind: 'notPicked' };
  }
  return referenceOf(form, field, issues);
}

export function stateReferenceOf(form: ReferenceForm, issues: Issues): { state?: string } {
  return withOptional('state', referenceOf(form, 'state', issues));
}

export function blankBonusForm(to: BonusTarget): BonusForm {
  return {
    kind: 'bonus',
    to,
    amount: blankValueForm(),
    weapon: '',
    checks: 'all',
    skill: SKILL_IDS[0] ?? 'acrobatics',
    ability: ABILITIES[0],
    damageOf: 'spell',
    spell: null,
    school: SPELL_SCHOOLS[0],
    plusSpellLevel: false,
    when: '',
    state: blankReference(),
  };
}

function blankRegainForm(): RegainForm {
  return {
    kind: 'none',
    of: 'spell',
    ofStated: false,
    all: false,
    count: '',
    limitLevels: false,
    levels: blankValueForm(),
    maxLevel: 'none',
    maxValue: blankValueForm(),
    die: '',
    buy: false,
    price: { ...blankReference(), of: 'own' },
    prices: '',
    optional: false,
    resource: { ...blankReference(), of: 'own' },
    amount: 'one',
    amountNumber: '',
    onInitiative: false,
    perLevel: '',
    afterShortRest: false,
  };
}

export function blankHealForm(): HealForm {
  return { dice: '', plus: false, amount: blankValueForm(), perSlotLevel: false };
}

export function blankCostForm(): CostForm {
  return { resource: { ...blankReference(), of: 'own' }, amount: '' };
}

export function blankRecoveryStep(): RecoveryStepForm {
  return { level: '', recovery: blankRecoveryForm() };
}

export function blankPlayForm(kind: PlayForm['kind']): PlayForm {
  switch (kind) {
    case 'bonus':
      return blankBonusForm(ROLL_BONUS_TARGETS[0] ?? 'ac');
    case 'resource':
      return {
        kind,
        id: null,
        name: '',
        uses: blankValueForm(),
        recovery: blankRecoveryForm(),
        pool: false,
        poolStated: false,
        sharedAs: '',
        recoveryFrom: [],
      };
    case 'state':
      return {
        kind,
        id: null,
        name: '',
        lasts: '',
        when: '',
        unlessMadeFor: false,
        endsOn: [],
        within: blankReference(),
        pick: false,
        pickId: null,
        pickKind: 'feature',
        pickCreatures: blankCreatureFilterForm(),
        pickFrom: 'children',
        pickParent: null,
        pickFeatures: [],
        change: 'never',
        changeLevel: '',
      };
    case 'action':
      return {
        kind,
        type: 'action',
        name: '',
        costs: [],
        starts: blankReference(),
        when: '',
        state: blankReference(),
        unlessState: blankReference(),
        regain: blankRegainForm(),
        ownCreatures: false,
        creatures: blankCreatureFilterForm(),
        bringsUp: blankReference(),
        slot: '',
        heals: false,
        heal: blankHealForm(),
      };
    case 'stateChange':
      return { kind, target: blankOtherReference(), lasts: '', drops: [] };
    case 'naturalWeapon':
      return {
        kind,
        name: '',
        martialArts: false,
        dice: '',
        damageType: '',
        abilities: [],
        reach: '',
        proficient: true,
        proficientStated: false,
        magical: 'no',
        magicalStated: false,
        magicalLevel: '',
        unarmed: false,
        state: blankReference(),
      };
    case 'advantage':
    case 'disadvantage':
      return { kind, on: 'attack', ability: '', skill: SKILL_IDS[0] ?? 'acrobatics', weapon: '', against: '', when: '', state: blankReference() };
  }
}

const slotTableText = (values: readonly number[] | undefined) => (values ?? []).join(', ');

function regainFormFrom(regain: Regain | undefined): RegainForm {
  const blank = blankRegainForm();
  if (regain === undefined) {
    return blank;
  }
  const form = { ...blank, kind: regain.kind, afterShortRest: regain.afterShortRest === true };
  switch (regain.kind) {
    case 'slots': {
      const { maxLevel } = regain;
      return {
        ...form,
        of: regain.of ?? 'spell',
        ofStated: regain.of !== undefined,
        all: regain.all === true,
        count: text(regain.count),
        limitLevels: regain.levels !== undefined,
        levels: regain.levels === undefined ? blank.levels : valueFormFrom(regain.levels),
        maxLevel: maxLevel === undefined ? 'none' : maxLevel.kind === 'rolled' ? 'rolled' : 'value',
        maxValue: maxLevel === undefined || maxLevel.kind === 'rolled' ? blank.maxValue : valueFormFrom(maxLevel),
        die: maxLevel?.kind === 'rolled' ? String(maxLevel.die) : '',
        buy: regain.price !== undefined,
        price: regain.price === undefined ? blank.price : referenceFormFrom(regain.price.resource),
        prices: slotTableText(regain.price?.perLevel),
        optional: regain.optional === true,
      };
    }
    case 'resource':
      return {
        ...form,
        resource: referenceFormFrom(regain.resource),
        amount: regain.amount === undefined ? 'one' : regain.amount === 'all' ? 'all' : 'number',
        amountNumber: typeof regain.amount === 'number' ? String(regain.amount) : '',
        onInitiative: regain.onInitiative !== undefined,
      };
    case 'fromSlot':
      return {
        ...form,
        of: regain.of ?? 'spell',
        ofStated: regain.of !== undefined,
        resource: referenceFormFrom(regain.resource),
        perLevel: slotTableText(regain.perLevel),
      };
  }
}

function healFormFrom(heal: Extract<Effect, { kind: 'action' }>['heal']): HealForm {
  const blank = blankHealForm();
  return heal === undefined
    ? blank
    : { dice: heal.dice, plus: heal.plus !== undefined, amount: heal.plus === undefined ? blank.amount : valueFormFrom(heal.plus), perSlotLevel: heal.perSlotLevel === true };
}

export function featurePickFrom(from: FeatureFrom, isFeature: boolean): FeatureFrom {
  return from === 'children' && !isFeature ? 'childrenOf' : from;
}

function pickFormFrom(of: StatePick['of']): Pick<StateForm, 'pickKind' | 'pickCreatures' | 'pickFrom' | 'pickParent' | 'pickFeatures'> {
  return of.type === 'feature'
    ? { pickKind: 'feature', pickCreatures: blankCreatureFilterForm(), ...featureFromForm(of.from) }
    : { pickKind: 'creature', pickCreatures: creatureFilterFormFrom(of.creatures), pickFrom: 'children', pickParent: null, pickFeatures: [] };
}

function featureFromForm(from: FeatureChoiceFrom): Pick<StateForm, 'pickFrom' | 'pickParent' | 'pickFeatures'> {
  if (Array.isArray(from)) {
    return { pickFrom: 'list', pickParent: null, pickFeatures: [...from] };
  }
  return from === 'children' ? { pickFrom: 'children', pickParent: null, pickFeatures: [] } : { pickFrom: 'childrenOf', pickParent: from.childrenOf, pickFeatures: [] };
}

type PlayEffect = Extract<Effect, { kind: PlayForm['kind'] }>;

export function playFormFrom(effect: PlayEffect): PlayForm {
  switch (effect.kind) {
    case 'bonus':
      return {
        ...blankBonusForm(effect.to),
        amount: valueFormFrom(effect.value),
        weapon: effect.weapon ?? '',
        checks: effect.skill !== undefined ? 'skill' : effect.ability !== undefined ? 'ability' : 'all',
        ...withOptional('skill', effect.skill),
        ...withOptional('ability', effect.ability),
        damageOf: effect.school === undefined ? 'spell' : 'school',
        spell: effect.spell ?? null,
        ...withOptional('school', effect.school),
        plusSpellLevel: effect.plusSpellLevel === true,
        when: whenFormOf(effect.when),
        state: referenceFormFrom(effect.state),
      };
    case 'resource':
      return {
        kind: 'resource',
        id: effect.id,
        name: effect.name,
        uses: valueFormFrom(effect.max),
        recovery: recoveryFormFrom(effect.recovery),
        pool: effect.pool === true,
        poolStated: effect.pool !== undefined,
        sharedAs: effect.sharedAs ?? '',
        recoveryFrom: (effect.recoveryFrom ?? []).map((step) => ({ level: String(step.level), recovery: recoveryFormFrom(step.recovery) })),
      };
    case 'state': {
      const { pick } = effect;
      return {
        ...(blankPlayForm('state') as StateForm),
        id: effect.id,
        name: effect.name,
        lasts: effect.lasts ?? '',
        when: whenFormOf(effect.when),
        unlessMadeFor: effect.unlessMadeFor === true,
        endsOn: [...(effect.endsOn ?? [])],
        within: referenceFormFrom(effect.within),
        ...(pick === undefined
          ? {}
          : {
              pick: true,
              pickId: pick.id,
              ...pickFormFrom(pick.of),
              change: pick.change === undefined ? 'never' : pick.change === true ? 'always' : 'level',
              changeLevel: typeof pick.change === 'number' ? String(pick.change) : '',
            }),
      };
    }
    case 'action': {
      const costs = effect.costs ?? (effect.uses === undefined ? [] : [{ resource: effect.uses, amount: effect.amount }]);
      return {
        kind: 'action',
        type: effect.type,
        name: effect.name ?? '',
        costs: costs.map((cost) => ({ resource: referenceFormFrom(cost.resource), amount: text(cost.amount) })),
        starts: referenceFormFrom(effect.starts),
        when: whenFormOf(effect.when),
        state: referenceFormFrom(effect.state),
        unlessState: referenceFormFrom(effect.unlessState),
        regain: regainFormFrom(effect.regain),
        ownCreatures: effect.creatures !== undefined,
        creatures: effect.creatures === undefined ? blankCreatureFilterForm() : creatureFilterFormFrom(effect.creatures),
        bringsUp: referenceFormFrom(effect.bringsUp),
        slot: text(effect.slot),
        heals: effect.heal !== undefined,
        heal: healFormFrom(effect.heal),
      };
    }
    case 'stateChange':
      return { kind: 'stateChange', target: referenceFormFrom(effect.of), lasts: effect.lasts, drops: [...(effect.drops ?? [])] };
    case 'naturalWeapon': {
      const { magical } = effect;
      return {
        kind: 'naturalWeapon',
        name: effect.name,
        martialArts: effect.damage.dice === MARTIAL_ARTS_DICE,
        dice: effect.damage.dice === MARTIAL_ARTS_DICE ? '' : effect.damage.dice,
        damageType: effect.damage.type,
        abilities: effect.ability === undefined ? [] : [effect.ability].flat(),
        reach: text(effect.reach),
        proficient: effect.proficient !== false,
        proficientStated: effect.proficient !== undefined,
        magical: magical === undefined || magical === false ? 'no' : magical === true ? 'always' : 'level',
        magicalStated: magical === false,
        magicalLevel: typeof magical === 'number' ? String(magical) : '',
        unarmed: effect.unarmed === true,
        state: referenceFormFrom(effect.state),
      };
    }
    case 'advantage':
    case 'disadvantage':
      return {
        kind: effect.kind,
        on: effect.on,
        ability: effect.ability ?? '',
        skill: effect.skill ?? SKILL_IDS[0] ?? 'acrobatics',
        weapon: effect.weapon ?? '',
        against: effect.against ?? '',
        when: whenFormOf(effect.when),
        state: referenceFormFrom(effect.state),
      };
  }
}

// The way a spell damage bonus picks its spells, and the spell level, go only on the target that has them; a weapon,
// a skill or an ability only on the targets that read them.
function bonusOf(form: BonusForm, issues: Issues): Effect | undefined {
  const value = valueInto(form.amount, VALUE_PREFIX, issues);
  const state = stateReferenceOf(form.state, issues);
  if (form.to === 'spellHealing' && state.state !== undefined) {
    rule('state', 'healingInState', issues);
  }
  const named = form.to === 'spellDamage' && form.damageOf === 'spell';
  const spell = named ? picked('spell', form.spell, issues) : undefined;
  const scoped = WEAPON_BONUS_TARGETS.some((to) => to === form.to) || (form.to === 'ac' && form.weapon === 'thisItem');
  if (value === undefined || (named && spell === undefined)) {
    return undefined;
  }
  return {
    kind: 'bonus',
    to: form.to,
    value,
    ...whenOf(form.when),
    ...(scoped && form.weapon !== '' ? { weapon: form.weapon } : {}),
    ...(form.to === 'skill' && form.checks === 'skill' ? { skill: form.skill } : {}),
    ...((form.to === 'skill' || form.to === 'save') && form.checks === 'ability' ? { ability: form.ability } : {}),
    ...(form.to !== 'spellDamage' ? {} : named ? withOptional('spell', spell) : { school: form.school }),
    ...(form.to === 'spellHealing' && form.plusSpellLevel ? { plusSpellLevel: true as const } : {}),
    ...state,
  };
}

function recoveryStepsOf(rows: readonly RecoveryStepForm[], issues: Issues): { level: number; recovery: Recovery }[] | undefined {
  const steps: { level: number; recovery: Recovery }[] = [];
  rows.forEach((row, index) => {
    const prefix = `recoveryFrom.${String(index)}`;
    const level = fieldOf(`${prefix}.level`, parseNumberField(row.level, FEATURE_LEVEL), issues);
    if (level !== undefined && steps.some((step) => step.level === level)) {
      issues[`${prefix}.level`] = { kind: 'duplicate' };
    }
    const recovery = recoveryInto(row.recovery, prefix, issues);
    if (level !== undefined && recovery !== undefined) {
      steps.push({ level, recovery });
    }
  });
  return steps.length === rows.length ? steps : undefined;
}

// An id once given is kept, so what names the resource or state still finds it; a new one comes from the name.
export function idOf(form: { id: string | null }, entryName: string | undefined, fallback: string, taken: readonly string[] | undefined): string {
  return form.id ?? freeChoiceId(idFromName(entryName ?? '', fallback), taken ?? []);
}

function resourceOf(form: ResourceForm, issues: Issues, ids: ChoiceIds): Effect | undefined {
  const entryName = fieldOf('name', name(form.name), issues);
  const max = valueInto(form.uses, VALUE_PREFIX, issues);
  const recovery = recoveryInto(form.recovery, 'recovery', issues);
  const recoveryFrom = recoveryStepsOf(form.recoveryFrom, issues);
  if (entryName === undefined || max === undefined || recovery === undefined || recoveryFrom === undefined) {
    return undefined;
  }
  const id = idOf(form, entryName, 'resource', ids.resources);
  return {
    kind: 'resource',
    id,
    name: entryName,
    max,
    recovery,
    ...(form.pool ? { pool: true } : form.poolStated ? { pool: false } : {}),
    ...(recoveryFrom.length === 0 ? {} : { recoveryFrom }),
    ...(form.sharedAs === '' ? {} : { sharedAs: form.sharedAs === SHARED_NEW ? freeChoiceId(id, ids.sharedKeys ?? []) : form.sharedAs }),
  };
}

function featureFromOf(form: StateForm, issues: Issues): FeatureChoiceFrom | undefined {
  switch (form.pickFrom) {
    case 'children':
      return 'children';
    case 'childrenOf': {
      const parent = picked('pickParent', form.pickParent, issues);
      return parent === undefined ? undefined : { childrenOf: parent };
    }
    case 'list':
      if (form.pickFeatures.length === 0) {
        issues.pickOptions = { kind: 'noOptions' };
        return undefined;
      }
      if (form.pickFeatures.length > PACK_LIMITS.choiceOptionsMax) {
        issues.pickOptions = { kind: 'tooMany', max: PACK_LIMITS.choiceOptionsMax };
        return undefined;
      }
      return [...form.pickFeatures];
  }
}

function pickedOf(form: StateForm, issues: Issues): StatePick['of'] | undefined {
  if (form.pickKind === 'creature') {
    const creatures = creatureFilterOf(form.pickCreatures, false, issues);
    return creatures === undefined ? undefined : { type: 'creature', creatures };
  }
  const from = featureFromOf(form, issues);
  return from === undefined ? undefined : { type: 'feature', from };
}

function pickOf(form: StateForm, issues: Issues): StatePick | null | undefined {
  if (!form.pick) {
    return null;
  }
  const of = pickedOf(form, issues);
  const level = form.change === 'level' ? fieldOf('changeLevel', parseNumberField(form.changeLevel, FEATURE_LEVEL), issues) : null;
  if (of === undefined || level === undefined) {
    return undefined;
  }
  return {
    id: form.pickId ?? PICK_IDS[form.pickKind],
    of,
    ...(form.change === 'always' ? { change: true as const } : withOptional('change', level)),
  };
}

function stateOf(form: StateForm, issues: Issues, ids: ChoiceIds): Effect | undefined {
  const entryName = fieldOf('name', name(form.name), issues);
  const lasts = fieldOf('lasts', optionalText(form.lasts, PACK_LIMITS.nameMaxLength), issues);
  const within = referenceOf(form.within, 'within', issues);
  const pick = pickOf(form, issues);
  if (entryName === undefined || lasts === undefined || pick === undefined) {
    return undefined;
  }
  const id = idOf(form, entryName, 'state', ids.states);
  if (within === `#${id}`) {
    rule('within', 'withinItself', issues);
  }
  const madeFor = form.unlessMadeFor && MADE_FOR_WHEN.some((when) => when === form.when);
  return {
    kind: 'state',
    id,
    name: entryName,
    ...withOptional('pick', pick),
    ...withOptional('within', within),
    ...withOptional('lasts', lasts),
    ...lineWhenOf(form.when),
    ...(madeFor ? { unlessMadeFor: true as const } : {}),
    ...(form.endsOn.length === 0 ? {} : { endsOn: [...form.endsOn] }),
  };
}

// "2, 3, 5": one number per slot level from the 1st; null when empty and not needed.
function slotTableOf(textValue: string, field: string, needed: boolean, issues: Issues): number[] | null | undefined {
  const parts = textValue.split(/[\s,]+/).filter((part) => part !== '');
  if (parts.length === 0 && !needed) {
    return null;
  }
  const values = parts.map((part) => (/^\d+$/.test(part) ? Number(part) : Number.NaN));
  const fits = values.every((value) => value >= PLAY_LIMITS.resourceMax.min && value <= PLAY_LIMITS.resourceMax.max);
  if (parts.length === 0 || parts.length > SPELL_LEVELS || !fits) {
    rule(field, 'slotTable', issues);
    return undefined;
  }
  return values;
}

function slotKindOf(form: RegainForm): { of?: SlotKind } {
  return form.of === 'pact' || form.ofStated ? { of: form.of } : {};
}

function slotsOf(form: RegainForm, issues: Issues): Regain | undefined {
  const after = form.afterShortRest ? { afterShortRest: true as const } : {};
  if (form.all) {
    return { kind: 'slots', ...slotKindOf(form), all: true, ...after };
  }
  const count = fieldOf('regainCount', optionalNumber(form.count, REGAIN_COUNT), issues);
  const levels = form.limitLevels ? valueInto(form.levels, 'regainLevels', issues) : null;
  const maxLevel =
    form.maxLevel === 'value'
      ? valueInto(form.maxValue, 'regainMax', issues)
      : form.maxLevel === 'rolled'
        ? (() => {
            const die = fieldOf('regainDie', parseNumberField(form.die, ROLLED_DIE), issues);
            return die === undefined ? undefined : { kind: 'rolled' as const, die };
          })()
        : null;
  const resource = form.buy ? requiredReference(form.price, 'price', issues) : null;
  const prices = form.buy ? slotTableOf(form.prices, 'prices', true, issues) : null;
  if (count === null && !form.limitLevels) {
    rule('regainCount', 'countOrLevels', issues);
  }
  if (form.buy && form.of === 'pact') {
    rule('regainOf', 'pactPrice', issues);
  }
  if (count === undefined || levels === undefined || maxLevel === undefined || prices === undefined) {
    return undefined;
  }
  return {
    kind: 'slots',
    ...slotKindOf(form),
    ...withOptional('count', count),
    ...withOptional('levels', levels),
    ...withOptional('maxLevel', maxLevel),
    ...(resource === null || prices === null ? {} : { price: { resource, perLevel: prices } }),
    ...(form.optional ? { optional: true as const } : {}),
    ...after,
  };
}

// What one use gives back; `spent` and `free`: the line's costs and whether it is a free line, which an initiative
// regain needs to spend nothing.
function regainOf(form: RegainForm, spent: readonly string[], free: boolean, issues: Issues): Regain | null | undefined {
  const after = form.afterShortRest ? { afterShortRest: true as const } : {};
  switch (form.kind) {
    case 'none':
      return null;
    case 'slots':
      return slotsOf(form, issues);
    case 'resource': {
      const resource = requiredReference(form.resource, 'regainResource', issues);
      const amount =
        form.amount === 'number' ? fieldOf('regainAmount', parseNumberField(form.amountNumber, PLAY_LIMITS.resourceMax), issues) : form.amount === 'all' ? 'all' : null;
      if (resource !== null && spent.includes(resource)) {
        rule('regainResource', 'givesBackSpent', issues);
      }
      if (form.onInitiative && (!free || spent.length > 0)) {
        rule('onInitiative', 'initiativeLine', issues);
      }
      if (form.onInitiative && form.afterShortRest) {
        rule('afterShortRest', 'initiativeAndRest', issues);
      }
      return resource === null || amount === undefined
        ? undefined
        : {
            kind: 'resource',
            resource,
            ...withOptional('amount', amount),
            ...(form.onInitiative ? { onInitiative: 'noneLeft' as const } : {}),
            ...after,
          };
    }
    case 'fromSlot': {
      const resource = requiredReference(form.resource, 'regainResource', issues);
      const perLevel = slotTableOf(form.perLevel, 'perLevel', false, issues);
      return resource === null || perLevel === undefined
        ? undefined
        : { kind: 'fromSlot', ...slotKindOf(form), resource, ...withOptional('perLevel', perLevel), ...after };
    }
  }
}

function costsOf(rows: readonly CostForm[], issues: Issues): { resource: string; amount: number | null }[] {
  const costs: { resource: string; amount: number | null }[] = [];
  rows.forEach((row, index) => {
    const field = `costs.${String(index)}` as const;
    const resource = requiredReference(row.resource, field, issues);
    const amount = fieldOf(`${field}.amount`, optionalNumber(row.amount, PLAY_LIMITS.resourceMax), issues);
    if (resource !== null && costs.some((cost) => cost.resource === resource)) {
      issues[field] = { kind: 'duplicate' };
    }
    if (resource !== null && amount !== undefined) {
      costs.push({ resource, amount });
    }
  });
  return costs;
}

// The states around one of the entry's own states ("#id"), outermost last, as far as the entry's own states lead.
function enclosing(state: string, within: Readonly<Record<string, string>>): string[] {
  const around: string[] = [];
  let next = state.startsWith('#') ? within[state.slice(1)] : undefined;
  while (next !== undefined && !around.includes(next)) {
    around.push(next);
    next = next.startsWith('#') ? within[next.slice(1)] : undefined;
  }
  return around;
}

function healOf(form: HealForm, issues: Issues): NonNullable<Extract<Effect, { kind: 'action' }>['heal']> | undefined {
  const dice = form.dice.trim();
  if (!CREATURE_DICE_PATTERN.test(dice)) {
    issues.healDice = { kind: 'dice' };
  }
  const plus = form.plus ? valueInto(form.amount, HEAL_PREFIX, issues) : null;
  if (issues.healDice !== undefined || plus === undefined) {
    return undefined;
  }
  return { dice, ...withOptional('plus', plus), ...(form.perSlotLevel ? { perSlotLevel: true as const } : {}) };
}

// A line's own creatures go only with a form it starts, which `ids` names when it knows the library. A line that brings
// a companion up, spends a slot or heals starts no state and gives nothing back. One that heals spends a cost or a slot,
// or it has no Use.
function lineRules(form: ActionForm, starts: string | null, ids: ChoiceIds, issues: Issues): void {
  const startsNothing = form.starts.of === 'none';
  const startsOrRegains = !startsNothing || form.regain.kind !== 'none';
  if (form.ownCreatures && (startsNothing || (starts !== null && ids.forms !== undefined && !ids.forms.includes(starts)))) {
    rule('ownCreatures', 'creaturesNeedForm', issues);
  }
  if (form.bringsUp.of !== 'none' && startsOrRegains) {
    rule('bringsUp', 'bringsUpAlone', issues);
  }
  if (form.slot !== '' && startsOrRegains) {
    rule('slot', 'slotAlone', issues);
  }
  if (form.heals && form.heal.perSlotLevel && form.slot === '') {
    rule('healPerSlotLevel', 'perSlotNeedsSlot', issues);
  }
  if (form.heals && (startsOrRegains || form.bringsUp.of !== 'none')) {
    rule('heal', 'healAlone', issues);
  } else if (form.heals && form.costs.length === 0 && form.slot === '') {
    rule('heal', 'healNeedsUse', issues);
  }
}

function actionOf(form: ActionForm, issues: Issues, ids: ChoiceIds): Effect | undefined {
  const within = ids.within ?? {};
  const lineName = fieldOf('name', optionalText(form.name, PACK_LIMITS.nameMaxLength), issues);
  const costs = costsOf(form.costs, issues);
  const starts = referenceOf(form.starts, 'starts', issues);
  const state = referenceOf(form.state, 'state', issues);
  const unlessState = referenceOf(form.unlessState, 'unlessState', issues);
  const creatures = form.ownCreatures ? creatureFilterOf(form.creatures, false, issues) : null;
  const bringsUp = referenceOf(form.bringsUp, 'bringsUp', issues);
  const slot = fieldOf('slot', optionalNumber(form.slot, LINE_SLOT), issues);
  const heal = form.heals ? healOf(form.heal, issues) : null;
  const regain = regainOf(
    form.regain,
    costs.map((cost) => cost.resource),
    form.type === 'free',
    issues,
  );
  if (starts !== null && starts === state) {
    rule('starts', 'startsOwnState', issues);
  }
  if (unlessState !== null && unlessState === state) {
    rule('unlessState', 'offInOwnState', issues);
  } else if (unlessState !== null && unlessState === starts) {
    rule('unlessState', 'offInStarted', issues);
  } else if (unlessState !== null && [state, starts].some((inner) => inner !== null && enclosing(inner, within).includes(unlessState))) {
    rule('unlessState', 'offInEnclosing', issues);
  }
  if (regain !== null && form.starts.of !== 'none') {
    rule('regain', 'regainAndStarts', issues);
  }
  lineRules(form, starts, ids, issues);
  const [only] = costs;
  if (lineName === undefined || regain === undefined || costs.length < form.costs.length || creatures === undefined || slot === undefined || heal === undefined) {
    return undefined;
  }
  return {
    kind: 'action',
    type: form.type,
    ...withOptional('name', lineName),
    ...(costs.length === 1 && only !== undefined ? { uses: only.resource, ...withOptional('amount', only.amount) } : {}),
    ...(costs.length > 1 ? { costs: costs.map((cost) => ({ resource: cost.resource, ...withOptional('amount', cost.amount) })) } : {}),
    ...withOptional('starts', starts),
    ...lineWhenOf(form.when),
    ...withOptional('regain', regain),
    ...withOptional('creatures', creatures),
    ...withOptional('bringsUp', bringsUp),
    ...withOptional('slot', slot),
    ...withOptional('heal', heal),
    ...withOptional('state', state),
    ...withOptional('unlessState', unlessState),
  };
}

// What a state change's "Lines it removes" and a note's "Goes with line" offer: the names it holds that the entry no
// longer shows, marked gone, then the entry's lines.
export function dropChoices(drops: readonly string[], lines: readonly string[]): { name: string; gone: boolean }[] {
  return [...drops.filter((drop) => !lines.includes(drop)).map((name) => ({ name, gone: true })), ...lines.map((name) => ({ name, gone: false }))];
}

function stateChangeOf(form: StateChangeForm, issues: Issues): Effect | undefined {
  const of = requiredReference(form.target, 'target', issues);
  const lasts = fieldOf('lasts', requiredText(form.lasts, PACK_LIMITS.nameMaxLength), issues);
  if (of === null || lasts === undefined) {
    return undefined;
  }
  return { kind: 'stateChange', of, lasts, ...(form.drops.length === 0 ? {} : { drops: [...form.drops] }) };
}

function naturalWeaponOf(form: NaturalWeaponForm, issues: Issues): Effect | undefined {
  const weaponName = fieldOf('name', name(form.name), issues);
  const dice = form.martialArts ? MARTIAL_ARTS_DICE : form.dice.trim();
  if (!form.martialArts && !DICE_PATTERN.test(dice)) {
    issues.dice = { kind: 'dice' };
  }
  const type = fieldOf('damageType', shortText(form.damageType), issues);
  const reach = fieldOf('reach', optionalNumber(form.reach, { min: 5, max: GEAR_LIMITS.feet.max }), issues);
  const magicalLevel = form.magical === 'level' ? fieldOf('magicalLevel', parseNumberField(form.magicalLevel, FEATURE_LEVEL), issues) : null;
  const state = stateReferenceOf(form.state, issues);
  if (weaponName === undefined || type === undefined || reach === undefined || magicalLevel === undefined || issues.dice !== undefined) {
    return undefined;
  }
  const [single] = form.abilities;
  const magical = form.magical === 'always' ? true : form.magical === 'level' ? magicalLevel : form.magicalStated ? false : null;
  return {
    kind: 'naturalWeapon',
    name: weaponName,
    damage: { dice, type },
    ...(form.abilities.length > 1 ? { ability: [...form.abilities] } : withOptional('ability', single)),
    ...withOptional('reach', reach),
    ...(!form.proficient ? { proficient: false } : form.proficientStated ? { proficient: true } : {}),
    ...withOptional('magical', magical),
    ...(form.unarmed ? { unarmed: true as const } : {}),
    ...state,
  };
}

// A weapon fits only an attack, a skill only a skill roll, an ability only a save or a check.
function advantageOf(form: AdvantageForm, issues: Issues): Effect | undefined {
  const against = fieldOf('against', optionalText(form.against, PACK_LIMITS.shortTextMaxLength), issues);
  const state = stateReferenceOf(form.state, issues);
  if (against === undefined) {
    return undefined;
  }
  return {
    kind: form.kind,
    on: form.on,
    ...((form.on === 'save' || form.on === 'check') && form.ability !== '' ? { ability: form.ability } : {}),
    ...(form.on === 'skill' ? { skill: form.skill } : {}),
    ...(form.on === 'attack' && form.weapon !== '' ? { weapon: form.weapon } : {}),
    ...withOptional('against', against),
    ...lineWhenOf(form.when),
    ...state,
  };
}

export function playEffectOf(form: PlayForm, issues: Issues, ids: ChoiceIds): Effect | undefined {
  switch (form.kind) {
    case 'bonus':
      return bonusOf(form, issues);
    case 'resource':
      return resourceOf(form, issues, ids);
    case 'state':
      return stateOf(form, issues, ids);
    case 'action':
      return actionOf(form, issues, ids);
    case 'stateChange':
      return stateChangeOf(form, issues);
    case 'naturalWeapon':
      return naturalWeaponOf(form, issues);
    case 'advantage':
    case 'disadvantage':
      return advantageOf(form, issues);
  }
}

export function referenceFields(prefix: ReferencePrefix): ReferenceField[] {
  return [referenceEntryField(prefix), prefix];
}

function recoveryFields(prefix: RecoveryPrefix): PlayField[] {
  return [`${prefix}.amount`, `${prefix}.shortRestAmount`];
}

export function recoveryStepFields(index: number): PlayField[] {
  return [`recoveryFrom.${String(index)}.level`, ...recoveryFields(`recoveryFrom.${String(index)}`)];
}

export function costFields(index: number): PlayField[] {
  return [...referenceFields(`costs.${String(index)}`), `costs.${String(index)}.amount`];
}

export function regainFields(form: RegainForm): PlayField[] {
  return [
    'regain',
    'regainOf',
    'regainCount',
    ...valueFields(form.levels, 'regainLevels'),
    ...valueFields(form.maxValue, 'regainMax'),
    'regainDie',
    ...referenceFields('price'),
    'prices',
    ...referenceFields('regainResource'),
    'regainAmount',
    'perLevel',
    'onInitiative',
    'afterShortRest',
  ];
}

// The fields of a play form in the order shown, and those under its More.
export function playFormFields(form: PlayForm): { own: PlayFormField[]; more: PlayField[] } {
  const state = referenceFields('state');
  switch (form.kind) {
    case 'bonus':
      return { own: ['spell', ...valueFields(form.amount, VALUE_PREFIX), ...state], more: [] };
    case 'resource':
      return {
        own: ['name', ...valueFields(form.uses, VALUE_PREFIX), ...recoveryFields('recovery')],
        more: [...form.recoveryFrom.flatMap((_, index) => recoveryStepFields(index)), 'recoveryFrom'],
      };
    case 'state': {
      const creatures = creatureFilterFields(form.pickCreatures);
      return { own: ['name', 'lasts'], more: [...referenceFields('within'), 'pickParent', 'pickOptions', ...creatures.own, ...creatures.more, 'changeLevel'] };
    }
    case 'action': {
      const creatures = creatureFilterFields(form.creatures);
      return {
        own: ['name', ...form.costs.flatMap((_, index) => costFields(index)), 'costs', ...referenceFields('starts'), ...state],
        more: [
          ...referenceFields('unlessState'),
          ...regainFields(form.regain),
          'ownCreatures',
          ...creatures.own,
          ...creatures.more,
          ...referenceFields('bringsUp'),
          'slot',
          'heal',
          'healDice',
          ...valueFields(form.heal.amount, HEAL_PREFIX),
          'healPerSlotLevel',
        ],
      };
    }
    case 'stateChange':
      return { own: [...referenceFields('target'), 'lasts'], more: [] };
    case 'naturalWeapon':
      return { own: ['name', 'dice', 'damageType', ...state], more: ['reach', 'magicalLevel'] };
    case 'advantage':
    case 'disadvantage':
      return { own: ['against', ...state], more: [] };
  }
}

export function playMoreFilled(form: PlayForm): boolean {
  switch (form.kind) {
    case 'resource':
      return form.pool || form.poolStated || form.sharedAs !== '' || form.recoveryFrom.length > 0;
    case 'state':
      return form.within.of !== 'none' || form.pick;
    case 'action':
      return form.unlessState.of !== 'none' || form.regain.kind !== 'none' || form.ownCreatures || form.bringsUp.of !== 'none' || form.slot !== '' || form.heals;
    case 'naturalWeapon':
      return form.reach.trim() !== '' || !form.proficient || form.magical !== 'no' || form.unarmed;
    default:
      return false;
  }
}

