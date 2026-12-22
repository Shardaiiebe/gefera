import { parseNumberField, type FieldIssue } from '@/domain/characterInput';
import type { Resource } from '@/domain/play';
import { resourceLeft } from '@/rules/resources';
import type { CastInput, SlotChoice } from '@/rules/spellcasting';

export interface CastForm {
  slot: SlotChoice;
  useResource: boolean;
  resourceId: string;
  amount: string;
}

export type CastFormProblem = { kind: 'amount'; issue: FieldIssue } | { kind: 'noneLeft'; name: string };

export type CastFormResult = { ok: true; input: Omit<CastInput, 'spell' | 'temporary'> } | { ok: false; problem: CastFormProblem };

export function slotChoiceKey(choice: SlotChoice): string {
  return choice.kind === 'slot' ? `slot:${String(choice.level)}` : choice.kind;
}

// A spell its grant casts at will without a slot (Fiendish Vigor) starts on no slot, and so does one the Actions tab
// casts with a free use, with that use's resource.
export function blankCastForm(choices: readonly SlotChoice[], resources: readonly Resource[], atWill: boolean, freeCast: string | null): CastForm {
  const free = resources.find((resource) => resource.id === freeCast);
  return {
    slot: atWill || free !== undefined ? { kind: 'none' } : (choices[0] ?? { kind: 'none' }),
    useResource: free !== undefined,
    resourceId: free?.id ?? resources[0]?.id ?? '',
    amount: '1',
  };
}

// Only a pool spends more than one at a time; any other resource spends one.
export function parseCastForm(form: CastForm, resources: readonly Resource[]): CastFormResult {
  const resource = form.useResource ? resources.find((entry) => entry.id === form.resourceId) : undefined;
  if (resource === undefined) {
    return { ok: true, input: { slot: form.slot, resource: null } };
  }
  const left = resourceLeft(resource);
  if (left <= 0) {
    return { ok: false, problem: { kind: 'noneLeft', name: resource.name } };
  }
  if (!resource.pool) {
    return { ok: true, input: { slot: form.slot, resource: { id: resource.id, amount: 1 } } };
  }
  const amount = parseNumberField(form.amount, { min: 1, max: left });
  return amount.ok
    ? { ok: true, input: { slot: form.slot, resource: { id: resource.id, amount: amount.value } } }
    : { ok: false, problem: { kind: 'amount', issue: amount.issue } };
}
