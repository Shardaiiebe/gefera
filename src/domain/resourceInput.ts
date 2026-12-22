import { parseNumberField, type FieldIssue, type FieldResult } from './characterInput';
import { PLAY_LIMITS, type RecoverAmount, type Recovery, type Resource } from './play';

export const RECOVERY_EVENTS = ['shortRest', 'longRest', 'dawn', 'manual'] as const satisfies readonly Recovery['on'][];

export const RECOVER_AMOUNT_KINDS = ['all', 'fixed', 'entered'] as const satisfies readonly RecoverAmount['kind'][];

export interface RecoveryForm {
  on: Recovery['on'];
  amountKind: RecoverAmount['kind'];
  amount: string;
  alsoShortRest: boolean;
  shortRestAmount: string;
}

export interface ResourceForm extends RecoveryForm {
  name: string;
  max: string;
  pool: boolean;
}

export const RECOVERY_FORM_TEXT_FIELDS = ['amount', 'shortRestAmount'] as const;

export type RecoveryFormTextField = (typeof RECOVERY_FORM_TEXT_FIELDS)[number];

export type RecoveryFormIssues = Partial<Record<RecoveryFormTextField, FieldIssue>>;

export type RecoveryFormResult = { ok: true; recovery: Recovery } | { ok: false; issues: RecoveryFormIssues };

export const RESOURCE_FORM_TEXT_FIELDS = ['name', 'max', 'amount', 'shortRestAmount'] as const;

export type ResourceFormTextField = (typeof RESOURCE_FORM_TEXT_FIELDS)[number];

export type ResourceFormIssues = Partial<Record<ResourceFormTextField, FieldIssue>>;

export type ResourceFields = Pick<Resource, 'name' | 'max' | 'pool' | 'recovery'>;

export type ResourceFormResult = { ok: true; fields: ResourceFields } | { ok: false; issues: ResourceFormIssues };

export function blankRecoveryForm(): RecoveryForm {
  return { on: 'longRest', amountKind: 'all', amount: '', alsoShortRest: false, shortRestAmount: '' };
}

export function blankResourceForm(): ResourceForm {
  return { name: '', max: '', pool: false, ...blankRecoveryForm() };
}

export function recoveryFormFrom(recovery: Recovery): RecoveryForm {
  const amount = recovery.on === 'manual' ? null : recovery.amount;
  const onShortRest = recovery.on === 'longRest' ? recovery.onShortRest : null;
  return {
    on: recovery.on,
    amountKind: amount?.kind ?? 'all',
    amount: amount?.kind === 'fixed' ? String(amount.amount) : '',
    alsoShortRest: onShortRest !== null,
    shortRestAmount: onShortRest === null ? '' : String(onShortRest),
  };
}

export function resourceFormFrom(resource: Resource): ResourceForm {
  return { name: resource.name, max: String(resource.max), pool: resource.pool, ...recoveryFormFrom(resource.recovery) };
}

function parseResourceName(text: string): FieldResult<string> {
  const name = text.trim();
  if (name === '') {
    return { ok: false, issue: { kind: 'empty' } };
  }
  return name.length > PLAY_LIMITS.resourceNameMaxLength
    ? { ok: false, issue: { kind: 'tooLong', max: PLAY_LIMITS.resourceNameMaxLength } }
    : { ok: true, value: name };
}

const ALL: FieldResult<RecoverAmount> = { ok: true, value: { kind: 'all' } };

function parseRecoverAmount(form: RecoveryForm): FieldResult<RecoverAmount> {
  switch (form.amountKind) {
    case 'all':
      return ALL;
    case 'entered':
      return { ok: true, value: { kind: 'entered' } };
    case 'fixed': {
      const parsed = parseNumberField(form.amount, PLAY_LIMITS.recoverAmount);
      return parsed.ok ? { ok: true, value: { kind: 'fixed', amount: parsed.value } } : parsed;
    }
  }
}

function parseShortRestAmount(form: RecoveryForm): FieldResult<number | null> {
  return form.on === 'longRest' && form.alsoShortRest
    ? parseNumberField(form.shortRestAmount, PLAY_LIMITS.recoverAmount)
    : { ok: true, value: null };
}

export function parseRecoveryForm(form: RecoveryForm): RecoveryFormResult {
  const results = {
    amount: form.on === 'manual' ? ALL : parseRecoverAmount(form),
    shortRestAmount: parseShortRestAmount(form),
  };
  const { amount, shortRestAmount } = results;
  if (!amount.ok || !shortRestAmount.ok) {
    const issues: RecoveryFormIssues = {};
    for (const field of RECOVERY_FORM_TEXT_FIELDS) {
      const result = results[field];
      if (!result.ok) {
        issues[field] = result.issue;
      }
    }
    return { ok: false, issues };
  }
  const recovery: Recovery =
    form.on === 'manual'
      ? { on: 'manual' }
      : form.on === 'longRest'
        ? { on: 'longRest', amount: amount.value, onShortRest: shortRestAmount.value }
        : { on: form.on, amount: amount.value };
  return { ok: true, recovery };
}

export function parseResourceForm(form: ResourceForm): ResourceFormResult {
  const name = parseResourceName(form.name);
  const max = parseNumberField(form.max, PLAY_LIMITS.resourceMax);
  const recovery = parseRecoveryForm(form);
  if (!name.ok || !max.ok || !recovery.ok) {
    const issues: ResourceFormIssues = recovery.ok ? {} : { ...recovery.issues };
    if (!name.ok) {
      issues.name = name.issue;
    }
    if (!max.ok) {
      issues.max = max.issue;
    }
    return { ok: false, issues };
  }
  return { ok: true, fields: { name: name.value, max: max.value, pool: form.pool, recovery: recovery.recovery } };
}

export function firstResourceIssue(issues: ResourceFormIssues): ResourceFormTextField | undefined {
  return RESOURCE_FORM_TEXT_FIELDS.find((field) => issues[field] !== undefined);
}

export function withoutResourceIssue(issues: ResourceFormIssues, field: ResourceFormTextField): ResourceFormIssues {
  const rest: ResourceFormIssues = {};
  for (const key of RESOURCE_FORM_TEXT_FIELDS) {
    const issue = issues[key];
    if (key !== field && issue !== undefined) {
      rest[key] = issue;
    }
  }
  return rest;
}

// A new resource starts full; an edited one keeps what was spent, up to its new maximum.
export function savedResources(resources: readonly Resource[], id: string, fields: ResourceFields): Resource[] {
  const existing = resources.find((resource) => resource.id === id);
  const saved: Resource = { id, ...fields, used: Math.min(existing?.used ?? 0, fields.max), source: existing?.source ?? null };
  return existing === undefined
    ? [...resources, saved]
    : resources.map((resource) => (resource.id === id ? saved : resource));
}

export function withoutResource(resources: readonly Resource[], id: string): Resource[] {
  return resources.filter((resource) => resource.id !== id);
}

export function canAddResource(resources: readonly Resource[]): boolean {
  return resources.length < PLAY_LIMITS.resourcesMax;
}

export function parseUseAmount(text: string, resource: Resource): FieldResult<number> {
  return parseNumberField(text, { min: 1, max: Math.max(1, resource.max - resource.used) });
}

export interface RegainForm {
  all: boolean;
  amount: string;
}

export function parseRegainForm(form: RegainForm, resource: Resource): FieldResult<number | 'all'> {
  return form.all ? { ok: true, value: 'all' } : parseNumberField(form.amount, { min: 1, max: Math.max(1, resource.used) });
}
