import { GEAR_FORM_TEXT_FIELDS, gearFormFrom, parseGearForm, type GearForm } from '@/gear/gearForm';
import { parseNumberField, type FieldResult } from '../characterInput';
import { parseEffectList } from '../effectForm';
import type { Effect } from '../effects';
import { textFromBlocks } from '../homebrewText';
import { PACK_LIMITS, type MagicItemEntry } from '../pack';
import { PLAY_LIMITS, type Recovery } from '../play';
import { blankRecoveryForm, parseRecoveryForm, recoveryFormFrom, type RecoveryForm } from '../resourceInput';
import {
  entryBase,
  issuesOf,
  made,
  NONE,
  parseDescription,
  parseName,
  parseOptionalText,
  parseOptionalWeight,
  refused,
  weightText,
  type HomebrewField,
  type HomebrewFormIssues,
  type HomebrewRow,
  type HomebrewStamp,
  type Parsed,
} from './shared';

export interface MagicItemHomebrewForm extends RecoveryForm {
  type: 'magic-item';
  name: string;
  kind: MagicItemEntry['kind'];
  rarity: MagicItemEntry['rarity'];
  attunement: boolean;
  by: string;
  charges: string;
  weight: string;
  isContainer: boolean;
  contentsWeightless: boolean;
  gear: GearForm;
  effects: Effect[];
  description: string;
}

export const MAGIC_ITEM_FIELDS = [
  'name',
  'by',
  'charges',
  'amount',
  'shortRestAmount',
  'weight',
  ...GEAR_FORM_TEXT_FIELDS,
  'effects',
  'description',
] as const satisfies readonly HomebrewField[];

export function blankMagicItemForm(): MagicItemHomebrewForm {
  return {
    type: 'magic-item',
    name: '',
    kind: 'wondrous',
    rarity: 'common',
    attunement: false,
    by: '',
    charges: '',
    ...blankRecoveryForm(),
    weight: '',
    isContainer: false,
    contentsWeightless: false,
    gear: gearFormFrom(null),
    effects: [],
    description: '',
  };
}

export function magicItemFormFrom(item: MagicItemEntry): MagicItemHomebrewForm {
  return {
    type: 'magic-item',
    name: item.name,
    kind: item.kind,
    rarity: item.rarity,
    attunement: item.attunement.required,
    by: item.attunement.by ?? '',
    charges: item.charges === null ? '' : String(item.charges.max),
    ...(item.charges === null ? blankRecoveryForm() : recoveryFormFrom(item.charges.recovery)),
    weight: weightText(item.weightHundredths),
    isContainer: item.isContainer,
    contentsWeightless: item.contentsWeightless,
    gear: gearFormFrom({ weapon: item.weapon, armor: item.armor }),
    effects: [...item.effects],
    description: textFromBlocks(item.text),
  };
}

function parseCharges(form: MagicItemHomebrewForm): {
  charges: FieldResult<number | null>;
  recovery: { ok: true; recovery: Recovery | null } | { ok: false; issues: HomebrewFormIssues };
} {
  if (form.charges.trim() === '') {
    return { charges: NONE, recovery: { ok: true, recovery: null } };
  }
  return { charges: parseNumberField(form.charges, PLAY_LIMITS.resourceMax), recovery: parseRecoveryForm(form) };
}

export function parseMagicItemForm(
  form: MagicItemHomebrewForm,
  stamp: HomebrewStamp,
  kept: MagicItemEntry | null,
): Parsed<HomebrewRow<'magic-item'>> {
  const { charges, recovery } = parseCharges(form);
  const results = {
    name: parseName(form.name),
    by: form.attunement ? parseOptionalText(form.by, PACK_LIMITS.textMaxLength) : NONE,
    charges,
    weight: parseOptionalWeight(form.weight),
    effects: parseEffectList(form.effects, 'magic-item'),
    description: parseDescription(form.description),
  };
  const gear = parseGearForm(form.gear);
  const { name, by, weight, effects, description } = results;
  if (!name.ok || !by.ok || !charges.ok || !recovery.ok || !weight.ok || !effects.ok || !description.ok || !gear.ok) {
    return refused({
      ...issuesOf(results),
      ...(recovery.ok ? {} : recovery.issues),
      ...(gear.ok ? {} : gear.issues),
    });
  }
  return made('magic-item', stamp, {
    ...entryBase(stamp, name.value, description.value, kept),
    effects: effects.value,
    kind: form.kind,
    rarity: form.rarity,
    attunement: { required: form.attunement, by: by.value },
    charges: charges.value === null || recovery.recovery === null ? null : { max: charges.value, recovery: recovery.recovery },
    weightHundredths: weight.value,
    isContainer: form.isContainer,
    contentsWeightless: form.isContainer && form.contentsWeightless,
    variantOf: kept?.variantOf ?? null,
    weapon: gear.gear?.weapon ?? null,
    armor: gear.gear?.armor ?? null,
  });
}
