import { ABILITIES, type Ability } from '@/rules/abilities';
import { CHARACTER_LIMITS } from './character';
import { parseNumberField } from './characterInput';
import type { ChoiceIds } from './choiceIds';
import {
  CREATURE_RULES,
  type CompanionRole,
  type CreatureProficiencyTarget,
  type CreatureRule,
  type CreatureType,
} from './creature';
import {
  blankCreatureFilterForm,
  creatureFilterFields,
  creatureFilterFormFrom,
  creatureFilterMoreFilled,
  creatureFilterOf,
  type CreatureFilterField,
  type CreatureFilterForm,
} from './creatureFilterForm';
import type { Effect } from './effects';
import { blankValueForm, fieldOf, name, rule, valueFields, valueFormFrom, valueInto, VALUE_PREFIX, type Issues, type ValueFields, type ValueForm } from './effectFormParts';
import {
  idOf,
  referenceFields,
  referenceFormFrom,
  requiredReference,
  stateReferenceOf,
  blankReference,
  type ReferenceField,
  type ReferenceForm,
} from './effectFormPlay';
import { CREATURE_LIMITS } from './packSchema';

type CreatureRuleKind = CreatureRule['rule'];

// `id`: the id the companion has, kept on an edit; a new one gets one from its name on Save.
interface CompanionForm {
  kind: 'companion';
  id: string | null;
  name: string;
  role: CompanionRole;
  creatures: CreatureFilterForm;
  state: ReferenceForm;
}

// A rule and each rule's own fields, as a creature rule effect and a spell's summons hold one.
export interface CreatureRuleParts {
  rule: CreatureRuleKind;
  to: CreatureProficiencyTarget[];
  value: ValueForm;
  ability: Ability;
  score: string;
  attacks: string;
  types: CreatureType[];
  widen: CreatureFilterForm;
}

// `on`: the companion or form it changes.
interface CreatureRuleForm extends CreatureRuleParts {
  kind: 'creatureRule';
  on: ReferenceForm;
}

export type CreatureForm = CompanionForm | CreatureRuleForm;

export type CreatureFormField = CreatureFilterField | 'proficiencyTargets' | 'score' | 'attacks';

type CreatureEffect = Extract<Effect, { kind: CreatureForm['kind'] }>;

export function blankCreatureRuleParts(rule: CreatureRuleKind): CreatureRuleParts {
  return { rule, to: [], value: blankValueForm(), ability: ABILITIES[0], score: '', attacks: '', types: [], widen: blankCreatureFilterForm() };
}

// A rule's fields as they start, on the companion or form `on` names.
export function blankCreatureRuleForm(rule: CreatureRuleKind, on: ReferenceForm): CreatureRuleForm {
  return { kind: 'creatureRule', on, ...blankCreatureRuleParts(rule) };
}

export function creatureRulePartsFrom(rule: CreatureRule): CreatureRuleParts {
  const parts = blankCreatureRuleParts(rule.rule);
  switch (rule.rule) {
    case 'proficiencyBonus':
      return { ...parts, to: [...rule.to] };
    case 'minHitPoints':
      return { ...parts, value: valueFormFrom(rule.value) };
    case 'minScore':
      return { ...parts, ability: rule.ability, score: String(rule.value) };
    case 'attacksPerAction':
      return { ...parts, attacks: String(rule.count) };
    case 'types':
      return { ...parts, types: [...rule.types] };
    case 'widen':
      return { ...parts, widen: creatureFilterFormFrom(rule.creatures) };
    case 'magicalAttacks':
    case 'noAttacks':
    case 'canCast':
    case 'reactionAttack':
      return parts;
  }
}

export function blankCreatureForm(kind: CreatureForm['kind']): CreatureForm {
  switch (kind) {
    case 'companion':
      return { kind, id: null, name: '', role: 'companion', creatures: blankCreatureFilterForm(), state: blankReference() };
    case 'creatureRule':
      return blankCreatureRuleForm(CREATURE_RULES[0], { ...blankReference(), of: 'own' });
  }
}

export function creatureFormFrom(effect: CreatureEffect): CreatureForm {
  if (effect.kind === 'companion') {
    return {
      kind: 'companion',
      id: effect.id,
      name: effect.name,
      role: effect.role,
      creatures: creatureFilterFormFrom(effect.creatures),
      state: referenceFormFrom(effect.state),
    };
  }
  return { kind: 'creatureRule', on: referenceFormFrom(effect.on), ...creatureRulePartsFrom(effect) };
}

function companionOf(form: CompanionForm, issues: Issues, ids: ChoiceIds): Effect | undefined {
  const entryName = fieldOf('name', name(form.name), issues);
  const creatures = creatureFilterOf(form.creatures, false, issues);
  const state = stateReferenceOf(form.state, issues);
  if (entryName === undefined || creatures === undefined) {
    return undefined;
  }
  return { kind: 'companion', id: idOf(form, entryName, 'companion', ids.states), name: entryName, role: form.role, creatures, ...state };
}

export function creatureRuleOf(form: CreatureRuleParts, issues: Issues): CreatureRule | undefined {
  switch (form.rule) {
    case 'proficiencyBonus':
      if (form.to.length === 0) {
        issues.proficiencyTargets = { kind: 'noOptions' };
        return undefined;
      }
      return { rule: form.rule, to: [...form.to] };
    case 'minHitPoints': {
      const value = valueInto(form.value, VALUE_PREFIX, issues);
      return value === undefined ? undefined : { rule: form.rule, value };
    }
    case 'minScore': {
      const value = fieldOf('score', parseNumberField(form.score, CHARACTER_LIMITS.abilityScore), issues);
      return value === undefined ? undefined : { rule: form.rule, ability: form.ability, value };
    }
    case 'attacksPerAction': {
      const count = fieldOf('attacks', parseNumberField(form.attacks, CREATURE_LIMITS.attacksPerAction), issues);
      return count === undefined ? undefined : { rule: form.rule, count };
    }
    case 'types':
      if (form.types.length === 0) {
        issues.creatureTypes = { kind: 'noOptions' };
        return undefined;
      }
      return { rule: form.rule, types: [...form.types] };
    case 'widen': {
      const creatures = creatureFilterOf(form.widen, true, issues);
      return creatures === undefined ? undefined : { rule: form.rule, creatures };
    }
    case 'magicalAttacks':
    case 'noAttacks':
    case 'canCast':
    case 'reactionAttack':
      return { rule: form.rule };
  }
}

// A companion or form that `ids` doesn't know is refused, as the pack would refuse it.
function creatureRuleEffectOf(form: CreatureRuleForm, issues: Issues, ids: ChoiceIds): Effect | undefined {
  const on = requiredReference(form.on, 'on', issues);
  if (on !== null && ids.creatures !== undefined && !ids.creatures.includes(on)) {
    rule('on', 'unknownCreature', issues);
  }
  const ruled = creatureRuleOf(form, issues);
  return on === null || ruled === undefined ? undefined : { kind: 'creatureRule', on, ...ruled };
}

export function creatureEffectOf(form: CreatureForm, issues: Issues, ids: ChoiceIds): Effect | undefined {
  return form.kind === 'companion' ? companionOf(form, issues, ids) : creatureRuleEffectOf(form, issues, ids);
}

function ruleOwnFields(form: CreatureRuleParts): (CreatureFormField | ValueFields<typeof VALUE_PREFIX>)[] {
  switch (form.rule) {
    case 'proficiencyBonus':
      return ['proficiencyTargets'];
    case 'minHitPoints':
      return valueFields(form.value, VALUE_PREFIX);
    case 'minScore':
      return ['score'];
    case 'attacksPerAction':
      return ['attacks'];
    case 'types':
    case 'widen':
      return ['creatureTypes'];
    default:
      return [];
  }
}

// The fields in the order shown, and those of them under More.
export function creatureFormFields(form: CreatureForm): {
  own: (CreatureFormField | ReferenceField | ValueFields<typeof VALUE_PREFIX> | 'name')[];
  more: (CreatureFormField | ReferenceField)[];
} {
  if (form.kind === 'companion') {
    const filter = creatureFilterFields(form.creatures);
    return { own: ['name', ...filter.own], more: [...filter.more, ...referenceFields('state')] };
  }
  const rule = creatureRuleFields(form);
  return { own: [...referenceFields('on'), ...rule.own], more: rule.more };
}

// A rule's own fields in the order shown, and those of them under More.
export function creatureRuleFields(form: CreatureRuleParts): { own: (CreatureFormField | ValueFields<typeof VALUE_PREFIX>)[]; more: CreatureFormField[] } {
  return { own: ruleOwnFields(form), more: form.rule === 'widen' ? creatureFilterFields(form.widen).more : [] };
}

export function creatureMoreFilled(form: CreatureForm): boolean {
  return form.kind === 'companion'
    ? form.state.of !== 'none' || creatureFilterMoreFilled(form.creatures)
    : form.rule === 'widen' && creatureFilterMoreFilled(form.widen);
}
