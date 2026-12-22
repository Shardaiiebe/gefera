import { describe, expect, it } from 'vitest';
import { applyItemChanges, type Item, type ItemFields } from './inventory';
import {
  blankItemForm,
  firstIssueField,
  itemChanges,
  itemFormFrom,
  madeForChanges,
  parseItemForm,
  withoutIssue,
  type ItemForm,
} from './itemInput';
import { parseName, type Name } from './name';

function nameOf(text: string): Name {
  const parsed = parseName(text);
  if (!parsed.ok) {
    throw new Error('bad test name');
  }
  return parsed.name;
}

function item(patch: Partial<Item> = {}): Item {
  return {
    id: 'rope',
    campaignId: 'k1',
    holder: { kind: 'character', id: 'h1' },
    name: 'Rope',
    quantity: 1,
    weightHundredths: 1000,
    value: { amount: 1, coin: 'gp' },
    notes: '',
    needsAttunement: false,
    attuned: false,
    equipped: false,
    gear: null,
    chargesUsed: 0,
    usesKept: {},
    madeFor: [],
    isContainer: false,
    contentsWeightless: false,
    libraryRef: null,
    createdAt: 1,
    updatedAt: 1,
    ...patch,
  };
}

function fieldsOf(source: Item, patch: Partial<ItemFields> = {}): ItemFields {
  return {
    name: nameOf(source.name),
    quantity: source.quantity,
    weightHundredths: source.weightHundredths,
    value: { ...source.value },
    notes: source.notes,
    needsAttunement: source.needsAttunement,
    isContainer: source.isContainer,
    contentsWeightless: source.contentsWeightless,
    ...patch,
  };
}

function form(patch: Partial<ItemForm>): ItemForm {
  return { ...blankItemForm(), ...patch };
}

describe('itemFormFrom', () => {
  it('shows weight in pounds and leaves zero weight and value empty', () => {
    expect(itemFormFrom(item({ weightHundredths: 250, value: { amount: 0, coin: 'sp' } }))).toMatchObject({
      weight: '2.5',
      valueAmount: '',
      valueCoin: 'sp',
    });
    expect(itemFormFrom(item({ weightHundredths: 0, value: { amount: 5, coin: 'gp' } }))).toMatchObject({
      weight: '',
      valueAmount: '5',
    });
  });

  it('round-trips through parseItemForm', () => {
    const source = item({ quantity: 3, weightHundredths: 125, notes: 'Hemp' });
    expect(parseItemForm(itemFormFrom(source))).toEqual({ ok: true, fields: fieldsOf(source) });
  });
});

describe('parseItemForm', () => {
  it('reads empty weight and value as zero', () => {
    const result = parseItemForm(form({ name: ' Torch ', quantity: '10' }));
    expect(result).toEqual({
      ok: true,
      fields: {
        name: 'Torch',
        quantity: 10,
        weightHundredths: 0,
        value: { amount: 0, coin: 'gp' },
        notes: '',
        needsAttunement: false,
        isContainer: false,
        contentsWeightless: false,
      },
    });
  });

  it('takes up to two decimals of weight', () => {
    const result = parseItemForm(form({ name: 'Ink', weight: '0.05' }));
    expect(result.ok && result.fields.weightHundredths).toBe(5);
    expect(parseItemForm(form({ name: 'Ink', weight: '0.055' }))).toMatchObject({
      ok: false,
      issues: { weight: { kind: 'range', min: 0, max: 9999.99 } },
    });
  });

  it('collects an issue per invalid field', () => {
    const result = parseItemForm(form({ name: ' ', quantity: '0', valueAmount: '-1', notes: 'x'.repeat(2001) }));
    expect(result).toEqual({
      ok: false,
      issues: {
        name: { kind: 'empty' },
        quantity: { kind: 'range', min: 1, max: 9999 },
        valueAmount: { kind: 'range', min: 0, max: 999999 },
        notes: { kind: 'tooLong', max: 2000 },
      },
    });
  });

  it('takes a container of one item', () => {
    const result = parseItemForm(form({ name: 'Backpack', quantity: '1', isContainer: true }));
    expect(result.ok && result.fields.quantity).toBe(1);
  });

  it('refuses a container of more than one item instead of dropping the rest', () => {
    expect(parseItemForm(form({ name: 'Sack', quantity: '5', isContainer: true }))).toEqual({
      ok: false,
      issues: { quantity: { kind: 'containerQuantity' } },
    });
  });

  it('checks the quantity range before the container rule', () => {
    expect(parseItemForm(form({ name: 'Sack', quantity: 'many', isContainer: true }))).toEqual({
      ok: false,
      issues: { quantity: { kind: 'range', min: 1, max: 9999 } },
    });
  });

  it('only keeps contents weigh nothing on a container', () => {
    const loose = parseItemForm(form({ name: 'Sack', contentsWeightless: true }));
    expect(loose.ok && loose.fields.contentsWeightless).toBe(false);
    const container = parseItemForm(form({ name: 'Sack', isContainer: true, contentsWeightless: true }));
    expect(container.ok && container.fields.contentsWeightless).toBe(true);
  });
});

describe('firstIssueField', () => {
  it('follows the form order', () => {
    expect(firstIssueField({ notes: { kind: 'empty' }, quantity: { kind: 'empty' } })).toBe('quantity');
    expect(firstIssueField({})).toBeUndefined();
  });
});

describe('itemChanges', () => {
  it('is empty when nothing changed', () => {
    const source = item();
    expect(itemChanges(source, fieldsOf(source))).toEqual([]);
  });

  it('lists each changed field', () => {
    const source = item();
    expect(
      itemChanges(
        source,
        fieldsOf(source, {
          name: nameOf('Silk rope'),
          weightHundredths: 500,
          value: { amount: 1, coin: 'pp' },
          notes: 'Fine',
          needsAttunement: true,
          quantity: 2,
        }),
      ),
    ).toEqual([
      { field: 'name', value: 'Silk rope' },
      { field: 'weightHundredths', value: 500 },
      { field: 'value', value: { amount: 1, coin: 'pp' } },
      { field: 'notes', value: 'Fine' },
      { field: 'needsAttunement', value: true },
      { field: 'quantity', value: 2 },
    ]);
  });

  function applyAll(source: Item, fields: ItemFields) {
    return applyItemChanges(source, itemChanges(source, fields), [], 2);
  }

  it('sets a stack to one before it becomes a container', () => {
    const source = item({ quantity: 3 });
    const fields = fieldsOf(source, { quantity: 1, isContainer: true, contentsWeightless: true });
    expect(itemChanges(source, fields)).toEqual([
      { field: 'quantity', value: 1 },
      { field: 'isContainer', value: true },
      { field: 'contentsWeightless', value: true },
    ]);
    expect(applyAll(source, fields)).toEqual({
      ok: true,
      put: [{ ...source, quantity: 1, isContainer: true, contentsWeightless: true, updatedAt: 2 }],
    });
  });

  it('stops being a container before the quantity grows', () => {
    const source = item({ isContainer: true, contentsWeightless: true });
    const fields = fieldsOf(source, { quantity: 4, isContainer: false, contentsWeightless: false });
    expect(itemChanges(source, fields)).toEqual([
      { field: 'isContainer', value: false },
      { field: 'quantity', value: 4 },
    ]);
    expect(applyAll(source, fields)).toEqual({
      ok: true,
      put: [{ ...source, quantity: 4, isContainer: false, contentsWeightless: false, updatedAt: 2 }],
    });
  });

  it('changes contents weigh nothing on a container', () => {
    const source = item({ isContainer: true });
    expect(itemChanges(source, fieldsOf(source, { contentsWeightless: true }))).toEqual([
      { field: 'contentsWeightless', value: true },
    ]);
  });
});

describe('madeForChanges', () => {
  it('changes the states the item is made for only when the set differs', () => {
    const marked = item({ madeFor: ['a#wings', 'b#veil'] });
    expect(madeForChanges(marked, ['b#veil', 'a#wings'])).toEqual([]);
    expect(madeForChanges(item(), [])).toEqual([]);
    expect(madeForChanges(marked, ['a#wings'])).toEqual([{ field: 'madeFor', value: ['a#wings'] }]);
    expect(madeForChanges(item(), ['a#wings'])).toEqual([{ field: 'madeFor', value: ['a#wings'] }]);
  });
});

describe('withoutIssue', () => {
  it('drops one field and keeps the rest', () => {
    expect(withoutIssue({ name: { kind: 'empty' }, notes: { kind: 'tooLong', max: 2000 } }, 'name')).toEqual({
      notes: { kind: 'tooLong', max: 2000 },
    });
  });
});
