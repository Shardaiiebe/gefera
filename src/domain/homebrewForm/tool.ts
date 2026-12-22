import type { Ability } from '@/rules/abilities';
import type { Coin } from '../coins';
import { textFromBlocks } from '../homebrewText';
import type { ToolCategory, ToolEntry } from '../pack';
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

export interface ToolHomebrewForm {
  type: 'tool';
  name: string;
  category: ToolCategory;
  ability: Ability | '';
  weight: string;
  valueAmount: string;
  valueCoin: Coin;
  description: string;
}

export const TOOL_FIELDS = ['name', 'weight', 'valueAmount', 'description'] as const satisfies readonly HomebrewField[];

const ONE_PIECE = { ok: true, value: 1 } as const;

export function blankToolForm(): ToolHomebrewForm {
  return { type: 'tool', name: '', category: 'artisan', ability: '', weight: '', valueAmount: '', valueCoin: 'gp', description: '' };
}

export function toolFormFrom(tool: ToolEntry): ToolHomebrewForm {
  return {
    type: 'tool',
    name: tool.name,
    category: tool.category,
    ability: tool.ability ?? '',
    weight: weightText(tool.weightHundredths),
    ...valueText(tool.value),
    description: textFromBlocks(tool.text),
  };
}

export function parseToolForm(form: ToolHomebrewForm, stamp: HomebrewStamp, kept: ToolEntry | null): Parsed<HomebrewRow<'tool'>> {
  const results = {
    name: parseName(form.name),
    weight: parseOptionalWeight(form.weight),
    valueAmount: parseValue(form.valueAmount, form.valueCoin, ONE_PIECE),
    description: parseDescription(form.description),
  };
  const { name, weight, valueAmount, description } = results;
  if (!name.ok || !weight.ok || !valueAmount.ok || !description.ok) {
    return refused(issuesOf(results));
  }
  return made('tool', stamp, {
    ...entryBase(stamp, name.value, description.value, kept),
    category: form.category,
    ability: form.ability === '' ? null : form.ability,
    weightHundredths: weight.value,
    value: valueAmount.value,
  });
}
