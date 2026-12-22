import { GEAR_FORM_TEXT_FIELDS, gearFormFrom, parseGearForm, type GearForm } from '@/gear/gearForm';
import { parseNumberField, type FieldResult } from '../characterInput';
import type { Coin } from '../coins';
import { parseEffectList } from '../effectForm';
import type { Effect } from '../effects';
import { textFromBlocks } from '../homebrewText';
import { ITEM_LIMITS } from '../inventory';
import type { FocusKind, ItemEntry } from '../pack';
import {
  entryBase,
  issuesOf,
  made,
  parseDescription,
  parseName,
  parseOptionalWeight,
  parseValue,
  refused,
  valueText,
  weightText,
  type HomebrewField,
  type HomebrewRow,
  type HomebrewStamp,
  type Parsed,
} from './shared';

export interface ItemHomebrewForm {
  type: 'item';
  name: string;
  category: ItemEntry['category'];
  weight: string;
  valueAmount: string;
  valueCoin: Coin;
  bundle: string;
  isContainer: boolean;
  contentsWeightless: boolean;
  gear: GearForm;
  focus: FocusKind | '';
  effects: Effect[];
  description: string;
}

export const ITEM_FIELDS = [
  'name',
  'weight',
  'valueAmount',
  'bundle',
  ...GEAR_FORM_TEXT_FIELDS,
  'effects',
  'description',
] as const satisfies readonly HomebrewField[];

export function blankItemForm(): ItemHomebrewForm {
  return {
    type: 'item',
    name: '',
    category: 'gear',
    weight: '',
    valueAmount: '',
    valueCoin: 'gp',
    bundle: '1',
    isContainer: false,
    contentsWeightless: false,
    gear: gearFormFrom(null),
    focus: '',
    effects: [],
    description: '',
  };
}

export function itemFormFrom(item: ItemEntry): ItemHomebrewForm {
  return {
    type: 'item',
    name: item.name,
    category: item.category,
    weight: weightText(item.weightHundredths),
    ...valueText(item.value),
    bundle: String(item.bundle),
    isContainer: item.isContainer,
    contentsWeightless: item.contentsWeightless,
    gear: gearFormFrom({ weapon: item.weapon, armor: item.armor }),
    focus: item.focus ?? '',
    effects: [...item.effects],
    description: textFromBlocks(item.text),
  };
}

// Only a plain weapon or armour can be equipped, so only those keep effects. The section stays while it holds any,
// so they can be removed.
export function showsItemEffects(form: Pick<ItemHomebrewForm, 'gear' | 'effects'>): boolean {
  return form.gear.weapon.on || form.gear.armor.on || form.effects.length > 0;
}

function parseItemEffects(form: ItemHomebrewForm): FieldResult<Effect[]> {
  if (form.effects.length > 0 && !form.gear.weapon.on && !form.gear.armor.on) {
    return { ok: false, issue: { kind: 'effectsNeedGear' } };
  }
  return parseEffectList(form.effects, 'item');
}

function parseBundle(text: string, isContainer: boolean): FieldResult<number> {
  const bundle = parseNumberField(text, ITEM_LIMITS.quantity);
  return bundle.ok && isContainer && bundle.value !== 1 ? { ok: false, issue: { kind: 'containerQuantity' } } : bundle;
}

export function parseItemForm(form: ItemHomebrewForm, stamp: HomebrewStamp, kept: ItemEntry | null): Parsed<HomebrewRow<'item'>> {
  const bundleResult = parseBundle(form.bundle, form.isContainer);
  const results = {
    name: parseName(form.name),
    weight: parseOptionalWeight(form.weight),
    valueAmount: parseValue(form.valueAmount, form.valueCoin, bundleResult),
    bundle: bundleResult,
    effects: parseItemEffects(form),
    description: parseDescription(form.description),
  };
  const gear = parseGearForm(form.gear);
  const { name, weight, valueAmount, bundle, effects, description } = results;
  if (!name.ok || !weight.ok || !valueAmount.ok || !bundle.ok || !effects.ok || !description.ok || !gear.ok) {
    return refused({ ...issuesOf(results), ...(gear.ok ? {} : gear.issues) });
  }
  return made('item', stamp, {
    ...entryBase(stamp, name.value, description.value, kept),
    effects: effects.value,
    category: form.category,
    weightHundredths: weight.value,
    value: valueAmount.value,
    bundle: bundle.value,
    isContainer: form.isContainer,
    contentsWeightless: form.isContainer && form.contentsWeightless,
    contents: kept?.contents ?? [],
    weapon: gear.gear?.weapon ?? null,
    armor: gear.gear?.armor ?? null,
    focus: form.category === 'focus' && form.focus !== '' ? form.focus : null,
  });
}
