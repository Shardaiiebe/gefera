import { ALLY_LIMITS, type Ally, type AllyAttack, type AllyFields } from './ally';
import type { Range } from './character';
import {
  parseNameField,
  parseNumberField,
  parseTextField,
  type FieldIssue,
  type FieldResult,
} from './characterInput';

export const ALLY_FORM_FIELDS = ['name', 'maxHitPoints', 'armorClass', 'initiativeBonus', 'speed', 'about'] as const;

export type AllyFormField = (typeof ALLY_FORM_FIELDS)[number];

export const ATTACK_FORM_FIELDS = ['name', 'toHit', 'damage'] as const;

export type AttackFormField = (typeof ATTACK_FORM_FIELDS)[number];

export interface AttackFormRow extends Record<AttackFormField, string> {
  key: number;
}

export interface AllyFormText extends Record<AllyFormField, string> {
  attacks: readonly AttackFormRow[];
  nextAttackKey: number;
}

export type AttackFormIssues = Record<AttackFormField, FieldIssue | null>;

export interface AllyFormIssues {
  fields: Record<AllyFormField, FieldIssue | null>;
  // By row key, so removing a row leaves the other rows' messages in place.
  attacks: Readonly<Partial<Record<number, AttackFormIssues>>>;
}

export type AllyFormInput = AllyFormField | `attack.${string}.${AttackFormField}`;

export type AllyFormResult = { ok: true; fields: AllyFields } | { ok: false; issues: AllyFormIssues };

export const NO_ALLY_FORM_ISSUES: AllyFormIssues = {
  fields: { name: null, maxHitPoints: null, armorClass: null, initiativeBonus: null, speed: null, about: null },
  attacks: {},
};

const BLANK_ATTACK: Record<AttackFormField, string> = { name: '', toHit: '', damage: '' };

export function attackInput(key: number, field: AttackFormField): AllyFormInput {
  return `attack.${String(key)}.${field}`;
}

export function allyFormText(ally: Ally | null): AllyFormText {
  const attacks = (ally?.attacks ?? []).map((attack, key) => ({
    key,
    name: attack.name,
    toHit: attack.toHit === null ? '' : String(attack.toHit),
    damage: attack.damage,
  }));
  return {
    name: ally?.name ?? '',
    maxHitPoints: ally === null ? '' : String(ally.hitPoints.max),
    armorClass: ally === null ? '' : String(ally.armorClass),
    initiativeBonus: String(ally?.initiativeBonus ?? 0),
    speed: ally?.speed ?? '',
    about: ally?.about ?? '',
    attacks,
    nextAttackKey: attacks.length,
  };
}

export function canAddAttack(text: AllyFormText): boolean {
  return text.attacks.length < ALLY_LIMITS.attacksMax;
}

export function addAttack(text: AllyFormText): AllyFormText {
  if (!canAddAttack(text)) {
    return text;
  }
  return {
    ...text,
    attacks: [...text.attacks, { key: text.nextAttackKey, ...BLANK_ATTACK }],
    nextAttackKey: text.nextAttackKey + 1,
  };
}

export function removeAttack(text: AllyFormText, key: number): AllyFormText {
  return { ...text, attacks: text.attacks.filter((row) => row.key !== key) };
}

export function changeAttack(text: AllyFormText, key: number, field: AttackFormField, value: string): AllyFormText {
  return { ...text, attacks: text.attacks.map((row) => (row.key === key ? { ...row, [field]: value } : row)) };
}

// A leading + is allowed, since bonuses are written that way.
export function parseBonusField(text: string, range: Range): FieldResult<number> {
  const trimmed = text.trim();
  return parseNumberField(/^\+\d/.test(trimmed) ? trimmed.slice(1) : trimmed, range);
}

function parseOptionalBonusField(text: string, range: Range): FieldResult<number | null> {
  return text.trim() === '' ? { ok: true, value: null } : parseBonusField(text, range);
}

function parseRequiredTextField(text: string, maxLength: number): FieldResult<string> {
  const parsed = parseTextField(text, maxLength);
  return parsed.ok && parsed.value === '' ? { ok: false, issue: { kind: 'empty' } } : parsed;
}

function isBlankAttack(row: AttackFormRow): boolean {
  return ATTACK_FORM_FIELDS.every((field) => row[field].trim() === '');
}

function issueOf<T>(result: FieldResult<T>): FieldIssue | null {
  return result.ok ? null : result.issue;
}

type AttackResult = { ok: true; attack: AllyAttack } | { ok: false; issues: AttackFormIssues };

function parseAttack(row: AttackFormRow): AttackResult {
  const name = parseRequiredTextField(row.name, ALLY_LIMITS.attackNameMaxLength);
  const toHit = parseOptionalBonusField(row.toHit, ALLY_LIMITS.toHit);
  const damage = parseTextField(row.damage, ALLY_LIMITS.damageMaxLength);
  if (name.ok && toHit.ok && damage.ok) {
    return { ok: true, attack: { name: name.value, toHit: toHit.value, damage: damage.value } };
  }
  return { ok: false, issues: { name: issueOf(name), toHit: issueOf(toHit), damage: issueOf(damage) } };
}

// A row left entirely blank is dropped rather than refused.
export function parseAllyForm(text: AllyFormText): AllyFormResult {
  const name = parseNameField(text.name);
  const maxHitPoints = parseNumberField(text.maxHitPoints, ALLY_LIMITS.hitPoints.max);
  const armorClass = parseNumberField(text.armorClass, ALLY_LIMITS.armorClass);
  const initiativeBonus = parseBonusField(text.initiativeBonus, ALLY_LIMITS.initiativeBonus);
  const speed = parseTextField(text.speed, ALLY_LIMITS.speedMaxLength);
  const about = parseTextField(text.about, ALLY_LIMITS.aboutMaxLength);
  const rows = text.attacks.filter((row) => !isBlankAttack(row));
  const attacks = rows.map((row) => ({ key: row.key, result: parseAttack(row) }));
  const parsedAttacks = attacks.flatMap(({ result }) => (result.ok ? [result.attack] : []));
  if (
    name.ok &&
    maxHitPoints.ok &&
    armorClass.ok &&
    initiativeBonus.ok &&
    speed.ok &&
    about.ok &&
    parsedAttacks.length === attacks.length
  ) {
    return {
      ok: true,
      fields: {
        name: name.value,
        maxHitPoints: maxHitPoints.value,
        armorClass: armorClass.value,
        initiativeBonus: initiativeBonus.value,
        speed: speed.value,
        attacks: parsedAttacks,
        about: about.value,
      },
    };
  }
  return {
    ok: false,
    issues: {
      fields: {
        name: issueOf(name),
        maxHitPoints: issueOf(maxHitPoints),
        armorClass: issueOf(armorClass),
        initiativeBonus: issueOf(initiativeBonus),
        speed: issueOf(speed),
        about: issueOf(about),
      },
      attacks: Object.fromEntries(
        attacks.flatMap(({ key, result }) => (result.ok ? [] : [[key, result.issues] as const])),
      ),
    },
  };
}

// In the order the dialog shows them: the stats, then each attack, then About.
export function firstAllyFormIssue(text: AllyFormText, issues: AllyFormIssues): AllyFormInput | null {
  const order: { input: AllyFormInput; issue: FieldIssue | null }[] = [
    ...ALLY_FORM_FIELDS.filter((field) => field !== 'about').map((field) => ({
      input: field,
      issue: issues.fields[field],
    })),
    ...text.attacks.flatMap((row) =>
      ATTACK_FORM_FIELDS.map((field) => ({
        input: attackInput(row.key, field),
        issue: issues.attacks[row.key]?.[field] ?? null,
      })),
    ),
    { input: 'about', issue: issues.fields.about },
  ];
  return order.find((entry) => entry.issue !== null)?.input ?? null;
}
