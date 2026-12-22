import { formatHundredths } from '@/rules/format';
import {
  parseNameField,
  parseNumberField,
  parseTextField,
  parseWeightField,
  type FieldIssue,
  type FieldResult,
} from './characterInput';
import type { Coin } from './coins';
import { ITEM_LIMITS, type Item, type ItemChange, type ItemFields, type ItemGear } from './inventory';

export interface ItemForm {
  name: string;
  quantity: string;
  weight: string;
  valueAmount: string;
  valueCoin: Coin;
  notes: string;
  needsAttunement: boolean;
  isContainer: boolean;
  contentsWeightless: boolean;
}

export const ITEM_FORM_TEXT_FIELDS = ['name', 'quantity', 'weight', 'valueAmount', 'notes'] as const;

export type ItemFormTextField = (typeof ITEM_FORM_TEXT_FIELDS)[number];

export type ItemFormIssues = Partial<Record<ItemFormTextField, FieldIssue>>;

export type ItemFormResult = { ok: true; fields: ItemFields } | { ok: false; issues: ItemFormIssues };

export function blankItemForm(): ItemForm {
  return {
    name: '',
    quantity: '1',
    weight: '',
    valueAmount: '',
    valueCoin: 'gp',
    notes: '',
    needsAttunement: false,
    isContainer: false,
    contentsWeightless: false,
  };
}

export function itemFormFrom(item: Item): ItemForm {
  return {
    name: item.name,
    quantity: String(item.quantity),
    weight: item.weightHundredths === 0 ? '' : formatHundredths(item.weightHundredths),
    valueAmount: item.value.amount === 0 ? '' : String(item.value.amount),
    valueCoin: item.value.coin,
    notes: item.notes,
    needsAttunement: item.needsAttunement,
    isContainer: item.isContainer,
    contentsWeightless: item.contentsWeightless,
  };
}

function emptyAsZero(text: string, parse: (text: string) => FieldResult<number>): FieldResult<number> {
  return text.trim() === '' ? { ok: true, value: 0 } : parse(text);
}

function parseQuantity(text: string, isContainer: boolean): FieldResult<number> {
  const quantity = parseNumberField(text, ITEM_LIMITS.quantity);
  return quantity.ok && isContainer && quantity.value !== 1
    ? { ok: false, issue: { kind: 'containerQuantity' } }
    : quantity;
}

export function parseItemForm(form: ItemForm): ItemFormResult {
  const results = {
    name: parseNameField(form.name),
    quantity: parseQuantity(form.quantity, form.isContainer),
    weight: emptyAsZero(form.weight, parseWeightField),
    valueAmount: emptyAsZero(form.valueAmount, (text) => parseNumberField(text, ITEM_LIMITS.valueAmount)),
    notes: parseTextField(form.notes, ITEM_LIMITS.notesMaxLength),
  };
  const { name, quantity, weight, valueAmount, notes } = results;
  if (name.ok && quantity.ok && weight.ok && valueAmount.ok && notes.ok) {
    return {
      ok: true,
      fields: {
        name: name.value,
        quantity: quantity.value,
        weightHundredths: weight.value,
        value: { amount: valueAmount.value, coin: form.valueCoin },
        notes: notes.value,
        needsAttunement: form.needsAttunement,
        isContainer: form.isContainer,
        contentsWeightless: form.isContainer && form.contentsWeightless,
      },
    };
  }
  const issues: ItemFormIssues = {};
  for (const field of ITEM_FORM_TEXT_FIELDS) {
    const result = results[field];
    if (!result.ok) {
      issues[field] = result.issue;
    }
  }
  return { ok: false, issues };
}

export function firstIssueField(issues: ItemFormIssues): ItemFormTextField | undefined {
  return ITEM_FORM_TEXT_FIELDS.find((field) => issues[field] !== undefined);
}

// Ordered so every step passes applyItemChange: a new container gets its quantity of 1 first, and a container
// stops being one before its quantity changes.
export function itemChanges(item: Item, fields: ItemFields): ItemChange[] {
  const changes: ItemChange[] = [];
  if (fields.name !== item.name) {
    changes.push({ field: 'name', value: fields.name });
  }
  if (fields.weightHundredths !== item.weightHundredths) {
    changes.push({ field: 'weightHundredths', value: fields.weightHundredths });
  }
  if (fields.value.amount !== item.value.amount || fields.value.coin !== item.value.coin) {
    changes.push({ field: 'value', value: { ...fields.value } });
  }
  if (fields.notes !== item.notes) {
    changes.push({ field: 'notes', value: fields.notes });
  }
  if (fields.needsAttunement !== item.needsAttunement) {
    changes.push({ field: 'needsAttunement', value: fields.needsAttunement });
  }
  const quantity: ItemChange[] =
    fields.quantity === item.quantity ? [] : [{ field: 'quantity', value: fields.quantity }];
  if (fields.isContainer && !item.isContainer) {
    changes.push(...quantity, { field: 'isContainer', value: true });
    if (fields.contentsWeightless) {
      changes.push({ field: 'contentsWeightless', value: true });
    }
  } else if (!fields.isContainer && item.isContainer) {
    changes.push({ field: 'isContainer', value: false }, ...quantity);
  } else {
    changes.push(...quantity);
    if (fields.contentsWeightless !== item.contentsWeightless) {
      changes.push({ field: 'contentsWeightless', value: fields.contentsWeightless });
    }
  }
  return changes;
}

export function gearChanges(item: Item, gear: ItemGear | null): ItemChange[] {
  return JSON.stringify(gear) === JSON.stringify(item.gear) ? [] : [{ field: 'gear', value: gear }];
}

export function madeForChanges(item: Item, madeFor: readonly string[]): ItemChange[] {
  const same = madeFor.length === item.madeFor.length && madeFor.every((key) => item.madeFor.includes(key));
  return same ? [] : [{ field: 'madeFor', value: [...madeFor] }];
}

export function withoutIssue(issues: ItemFormIssues, field: ItemFormTextField): ItemFormIssues {
  const rest: ItemFormIssues = {};
  for (const key of ITEM_FORM_TEXT_FIELDS) {
    const issue = issues[key];
    if (key !== field && issue !== undefined) {
      rest[key] = issue;
    }
  }
  return rest;
}
