import type { Ability } from '@/rules/abilities';
import { parseNumberField, parseOptionalNumberField, type FieldIssue, type FieldResult } from '../characterInput';
import {
  CREATURE_RESTS,
  DAMAGE_TYPES,
  type CreatureAction,
  type CreatureAttack,
  type CreatureDamage,
  type CreatureUses,
} from '../creature';
import { plainLine, plainLines } from '../homebrewText';
import { PACK_LIMITS } from '../pack';
import { CREATURE_DICE_PATTERN, CREATURE_LIMITS } from '../packSchema';
import { damageTypeForm, damageTypeText, type DamageTypeForm } from './creatureChoices';
import {
  addsSpellAttack,
  isBlankNumber,
  numberFields,
  numberForm,
  parseBonusNumber,
  plainNumberForm,
  type NumberForm,
  type NumberResult,
  type TermField,
} from './creatureNumberForm';
import { NONE, parseRequiredText } from './shared';

export function parseLines(text: string, maxLength: number): FieldResult<string> {
  const value = plainLines(text).join('\n');
  if (value === '') {
    return { ok: false, issue: { kind: 'noText' } };
  }
  return value.length > maxLength ? { ok: false, issue: { kind: 'tooLong', max: maxLength } } : { ok: true, value };
}

export const USES_KINDS = ['none', 'perDay', 'recharge', ...CREATURE_RESTS] as const;

export interface UsesForm {
  kind: (typeof USES_KINDS)[number];
  count: string;
  min: string;
}

export interface DamagePartForm extends DamageTypeForm {
  dice: string;
  bonus: NumberForm;
}

export interface AttackForm {
  name: string;
  type: CreatureAttack['type'];
  toHit: NumberForm;
  // Null for the owner's spell attack.
  ability: Ability | null;
  reach: string;
  rangeNormal: string;
  rangeLong: string;
  damage: DamagePartForm[];
  text: string;
  uses: UsesForm;
}

export interface ActionForm {
  name: string;
  timing: CreatureAction['timing'];
  text: string;
  uses: UsesForm;
}

type DamageBonusField = `damageBonus.${string}`;

export type CreaturePartField =
  | 'name'
  | 'toHit'
  | TermField<'toHit'>
  | 'ability'
  | 'reach'
  | 'rangeNormal'
  | 'rangeLong'
  | `damageDice.${string}`
  | DamageBonusField
  | TermField<DamageBonusField>
  | `damageType.${string}`
  | 'text'
  | 'usesCount'
  | 'usesMin';

export type CreaturePartIssues = Partial<Record<CreaturePartField, FieldIssue>>;

export type PartResult<T> = { ok: true; value: T } | { ok: false; issues: CreaturePartIssues };

const damageFields = (index: number) =>
  [`damageDice.${String(index)}`, `damageBonus.${String(index)}`, `damageType.${String(index)}`] as const;

export function damagePartFields(damage: readonly DamagePartForm[]): CreaturePartField[] {
  return damage.flatMap((part, index) => {
    const [diceField, bonusField, typeField] = damageFields(index);
    return [diceField, ...numberFields(bonusField, part.bonus), typeField];
  });
}

export function attackFields(form: AttackForm): CreaturePartField[] {
  return [
    'name',
    ...numberFields('toHit', form.toHit),
    'ability',
    ...(form.type === 'melee' ? (['reach'] as const) : (['rangeNormal', 'rangeLong'] as const)),
    ...damagePartFields(form.damage),
    'text',
    'usesCount',
    'usesMin',
  ];
}

export const ACTION_FIELDS: readonly CreaturePartField[] = ['name', 'text', 'usesCount', 'usesMin'];

export const ATTACK_MORE_FIELDS: readonly CreaturePartField[] = ['text', 'usesCount', 'usesMin'];

export const ACTION_MORE_FIELDS: readonly CreaturePartField[] = ['usesCount', 'usesMin'];

function blankUses(): UsesForm {
  return { kind: 'none', count: '', min: '' };
}

export function blankDamagePart(): DamagePartForm {
  return { dice: '', bonus: plainNumberForm(''), type: DAMAGE_TYPES[0], otherType: '' };
}

export function blankAttackForm(): AttackForm {
  return {
    name: '',
    type: 'melee',
    toHit: plainNumberForm(''),
    ability: 'str',
    reach: '5',
    rangeNormal: '',
    rangeLong: '',
    damage: [blankDamagePart()],
    text: '',
    uses: blankUses(),
  };
}

export function blankActionForm(): ActionForm {
  return { name: '', timing: 'action', text: '', uses: blankUses() };
}

function usesFormFrom(uses: CreatureUses | null): UsesForm {
  switch (uses?.kind) {
    case undefined:
      return blankUses();
    case 'perDay':
      return { ...blankUses(), kind: 'perDay', count: String(uses.count) };
    case 'recharge':
      return { ...blankUses(), kind: 'recharge', min: String(uses.min) };
    case 'rest':
      return { ...blankUses(), kind: uses.rest, count: String(uses.count) };
  }
}

export function attackFormFrom(attack: CreatureAttack): AttackForm {
  return {
    name: attack.name,
    type: attack.type,
    toHit: numberForm(attack.toHit),
    ability: attack.ability,
    reach: attack.reach === null ? '' : String(attack.reach),
    rangeNormal: attack.range === null ? '' : String(attack.range.normal),
    rangeLong: attack.range === null || attack.range.long === null ? '' : String(attack.range.long),
    damage: attack.damage.map((part) => ({
      dice: part.dice ?? '',
      bonus: part.bonus === 0 ? plainNumberForm('') : numberForm(part.bonus),
      ...damageTypeForm(part.type),
    })),
    text: attack.text ?? '',
    uses: usesFormFrom(attack.uses),
  };
}

export function actionFormFrom(action: CreatureAction): ActionForm {
  return { name: action.name, timing: action.timing, text: action.text, uses: usesFormFrom(action.uses) };
}

function parseUses(form: UsesForm, issues: CreaturePartIssues): CreatureUses | null {
  if (form.kind === 'none') {
    return null;
  }
  if (form.kind === 'recharge') {
    const min = parseNumberField(form.min, CREATURE_LIMITS.recharge);
    if (!min.ok) {
      issues.usesMin = min.issue;
      return null;
    }
    return { kind: 'recharge', min: min.value };
  }
  const count = parseNumberField(form.count, CREATURE_LIMITS.uses);
  if (!count.ok) {
    issues.usesCount = count.issue;
    return null;
  }
  return form.kind === 'perDay' ? { kind: 'perDay', count: count.value } : { kind: 'rest', count: count.value, rest: form.kind };
}

// `index`: the part being edited, null for a new one.
export function takenPartNames(
  attacks: readonly CreatureAttack[],
  actions: readonly CreatureAction[],
  own: 'attacks' | 'actions',
  index: number | null,
): string[] {
  return [
    ...attacks.filter((_, at) => own !== 'attacks' || at !== index).map((attack) => attack.name),
    ...actions.filter((_, at) => own !== 'actions' || at !== index).map((action) => action.name),
  ];
}

// Attacks and actions share their names, as a companion counts the uses it spends by name.
function parsePartName(text: string, taken: readonly string[]): FieldResult<string> {
  const name = parseRequiredText(text, PACK_LIMITS.nameMaxLength);
  return name.ok && taken.includes(name.value) ? { ok: false, issue: { kind: 'partNameTaken' } } : name;
}

function parseDamagePart(form: DamagePartForm, index: number, issues: CreaturePartIssues): CreatureDamage | null {
  const [diceField, bonusField, typeField] = damageFields(index);
  const diceText = plainLine(form.dice);
  const dice = diceText === '' ? null : diceText;
  const bonus: NumberResult<DamageBonusField> = isBlankNumber(form.bonus)
    ? { ok: true, value: 0 }
    : parseBonusNumber(form.bonus, CREATURE_LIMITS.damageBonus, bonusField);
  const type = damageTypeText(form);
  if (dice !== null && !CREATURE_DICE_PATTERN.test(dice)) {
    issues[diceField] = { kind: 'dice' };
  }
  if (!bonus.ok) {
    Object.assign(issues, bonus.issues);
  } else if (dice === null && typeof bonus.value === 'number' && bonus.value <= 0) {
    issues[bonusField] = { kind: 'flatDamage' };
  }
  if (type === '') {
    issues[typeField] = { kind: 'damageType' };
  } else if (type.length > PACK_LIMITS.shortTextMaxLength) {
    issues[typeField] = { kind: 'tooLong', max: PACK_LIMITS.shortTextMaxLength };
  }
  return bonus.ok ? { dice, bonus: bonus.value, type } : null;
}

type Distance = Pick<CreatureAttack, 'reach' | 'range'>;

function parseDistance(form: AttackForm, issues: CreaturePartIssues): Distance {
  if (form.type === 'melee') {
    const reach = parseNumberField(form.reach, CREATURE_LIMITS.reach);
    if (!reach.ok) {
      issues.reach = reach.issue;
    }
    return { reach: reach.ok ? reach.value : null, range: null };
  }
  const normal = parseNumberField(form.rangeNormal, CREATURE_LIMITS.range);
  const long = parseOptionalNumberField(form.rangeLong, CREATURE_LIMITS.range);
  if (!normal.ok) {
    issues.rangeNormal = normal.issue;
  }
  if (!long.ok) {
    issues.rangeLong = long.issue;
  } else if (normal.ok && long.value !== null && long.value <= normal.value) {
    issues.rangeLong = { kind: 'longRange' };
  }
  return { reach: null, range: normal.ok && long.ok ? { normal: normal.value, long: long.value } : null };
}

// The owner's spell attack makes the to hit exactly when no ability does, as the pack schema has it.
function abilityIssue(form: AttackForm): FieldIssue | null {
  const spellAttack = addsSpellAttack(form.toHit);
  if (form.ability === null) {
    return spellAttack ? null : { kind: 'spellAttackWithoutTerm' };
  }
  return spellAttack ? { kind: 'spellAttackTerm' } : null;
}

// `taken`: the names of the creature's other attacks and actions.
export function parseAttackForm(form: AttackForm, taken: readonly string[]): PartResult<CreatureAttack> {
  const issues: CreaturePartIssues = {};
  const name = parsePartName(form.name, taken);
  const toHit = parseBonusNumber(form.toHit, CREATURE_LIMITS.bonus, 'toHit');
  const ability = abilityIssue(form);
  const text = plainLines(form.text).length === 0 ? NONE : parseLines(form.text, PACK_LIMITS.paragraphMaxLength);
  if (!name.ok) {
    issues.name = name.issue;
  }
  if (!toHit.ok) {
    Object.assign(issues, toHit.issues);
  }
  if (ability !== null) {
    issues.ability = ability;
  }
  const distance = parseDistance(form, issues);
  const damage = form.damage.map((part, index) => parseDamagePart(part, index, issues));
  if (!text.ok) {
    issues.text = text.issue;
  }
  const uses = parseUses(form.uses, issues);
  if (!name.ok || !toHit.ok || !text.ok || Object.keys(issues).length > 0) {
    return { ok: false, issues };
  }
  return {
    ok: true,
    value: {
      name: name.value,
      type: form.type,
      toHit: toHit.value,
      ability: form.ability,
      ...distance,
      damage: damage.filter((part) => part !== null),
      text: text.value,
      uses,
    },
  };
}

export function parseActionForm(form: ActionForm, taken: readonly string[]): PartResult<CreatureAction> {
  const issues: CreaturePartIssues = {};
  const name = parsePartName(form.name, taken);
  const text = parseLines(form.text, PACK_LIMITS.paragraphMaxLength);
  if (!name.ok) {
    issues.name = name.issue;
  }
  if (!text.ok) {
    issues.text = text.issue;
  }
  const uses = parseUses(form.uses, issues);
  if (!name.ok || !text.ok || Object.keys(issues).length > 0) {
    return { ok: false, issues };
  }
  return { ok: true, value: { name: name.value, text: text.value, uses, timing: form.timing } };
}

export function usesFilled(uses: UsesForm): boolean {
  return uses.kind !== 'none';
}
