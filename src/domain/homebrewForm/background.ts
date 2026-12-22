import { parseNumberField } from '../characterInput';
import { blankCoinForm, type CoinForm } from '../coinInput';
import { COIN_LIMITS, COINS, noCoins, type Coins } from '../coins';
import { parseEffectList } from '../effectForm';
import type { Effect } from '../effects';
import { plainLine, textFromBlocks } from '../homebrewText';
import { ITEM_LIMITS } from '../inventory';
import { PACK_LIMITS, type BackgroundEntry } from '../pack';
import {
  entryBase,
  issuesOf,
  made,
  parseDescription,
  parseName,
  refused,
  type HomebrewField,
  type HomebrewFormIssues,
  type HomebrewRow,
  type HomebrewStamp,
  type Parsed,
} from './shared';

export const EQUIPMENT_ROWS_MAX = PACK_LIMITS.referencesMax;

export interface EquipmentRowForm {
  name: string;
  item: string | null;
  quantity: string;
}

export interface BackgroundHomebrewForm {
  type: 'background';
  name: string;
  effects: Effect[];
  equipment: EquipmentRowForm[];
  coins: CoinForm;
  description: string;
}

export function backgroundFields(form: BackgroundHomebrewForm): HomebrewField[] {
  return [
    'name',
    ...form.equipment.flatMap((_, index) => [`equipmentName.${String(index)}` as const, `equipmentQuantity.${String(index)}` as const]),
    ...COINS,
    'effects',
    'description',
  ];
}

export function blankEquipmentRow(): EquipmentRowForm {
  return { name: '', item: null, quantity: '1' };
}

export function blankBackgroundForm(): BackgroundHomebrewForm {
  return { type: 'background', name: '', effects: [], equipment: [], coins: blankCoinForm(), description: '' };
}

export function backgroundFormFrom(background: BackgroundEntry): BackgroundHomebrewForm {
  const coins = blankCoinForm();
  for (const coin of COINS) {
    coins[coin] = background.startingCoins[coin] === 0 ? '' : String(background.startingCoins[coin]);
  }
  return {
    type: 'background',
    name: background.name,
    effects: [...background.effects],
    equipment: background.startingEquipment.map((row) => ({ name: row.name, item: row.item, quantity: String(row.quantity) })),
    coins,
    description: textFromBlocks(background.text),
  };
}

type EquipmentResult = { ok: true; rows: BackgroundEntry['startingEquipment'] } | { ok: false; issues: HomebrewFormIssues };

function parseEquipment(rows: readonly EquipmentRowForm[]): EquipmentResult {
  const issues: HomebrewFormIssues = {};
  const parsed: BackgroundEntry['startingEquipment'] = [];
  rows.forEach((row, index) => {
    const name = plainLine(row.name);
    const quantity = parseNumberField(row.quantity, ITEM_LIMITS.quantity);
    if (name === '') {
      issues[`equipmentName.${String(index)}`] = { kind: 'noText' };
    } else if (name.length > PACK_LIMITS.nameMaxLength) {
      issues[`equipmentName.${String(index)}`] = { kind: 'tooLong', max: PACK_LIMITS.nameMaxLength };
    }
    if (!quantity.ok) {
      issues[`equipmentQuantity.${String(index)}`] = quantity.issue;
    } else {
      parsed.push({ name, item: row.item, quantity: quantity.value });
    }
  });
  return Object.keys(issues).length > 0 ? { ok: false, issues } : { ok: true, rows: parsed };
}

type CoinsResult = { ok: true; coins: Coins } | { ok: false; issues: HomebrewFormIssues };

function parseCoins(form: CoinForm): CoinsResult {
  const coins = noCoins();
  const issues: HomebrewFormIssues = {};
  for (const coin of COINS) {
    const parsed = form[coin].trim() === '' ? { ok: true as const, value: 0 } : parseNumberField(form[coin], COIN_LIMITS.amount);
    if (parsed.ok) {
      coins[coin] = parsed.value;
    } else {
      issues[coin] = parsed.issue;
    }
  }
  return Object.keys(issues).length > 0 ? { ok: false, issues } : { ok: true, coins };
}

export function parseBackgroundForm(
  form: BackgroundHomebrewForm,
  stamp: HomebrewStamp,
  kept: BackgroundEntry | null,
): Parsed<HomebrewRow<'background'>> {
  const results = {
    name: parseName(form.name),
    effects: parseEffectList(form.effects, 'background'),
    description: parseDescription(form.description),
  };
  const equipment = parseEquipment(form.equipment);
  const coins = parseCoins(form.coins);
  const { name, effects, description } = results;
  if (!name.ok || !effects.ok || !description.ok || !equipment.ok || !coins.ok) {
    return refused({
      ...issuesOf(results),
      ...(equipment.ok ? {} : equipment.issues),
      ...(coins.ok ? {} : coins.issues),
    });
  }
  return made('background', stamp, {
    ...entryBase(stamp, name.value, description.value, kept),
    effects: effects.value,
    startingEquipment: equipment.rows,
    startingCoins: coins.coins,
  });
}
