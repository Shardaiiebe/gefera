import { formatHundredths } from '@/rules/format';
import type { GearFormTextField } from '@/gear/gearForm';
import {
  parseNameField,
  parseNumberField,
  parseWeightField,
  type FieldIssue,
  type FieldResult,
} from '../characterInput';
import type { Coin } from '../coins';
import { blocksFromText, plainLine } from '../homebrewText';
import { ITEM_LIMITS, type ItemValue } from '../inventory';
import { pieceValue } from '../libraryCopy';
import type { Name } from '../name';
import {
  entryIdPrefix,
  entryTextLength,
  HOMEBREW_EDITION,
  PACK_LIMITS,
  type EntryBase,
  type EntryOf,
  type EntryType,
  type TextBlock,
} from '../pack';
import type { RecoveryFormTextField } from '../resourceInput';
import type { CreatureField } from './creature';
import type { RequirementField } from './requirementForm';
import type { SpellLineField } from './spellLineForm';
import type { SummonsField } from './summonsForm';

export const HOMEBREW_BOOK = 'Homebrew';

export type RowField =
  | `equipmentName.${string}`
  | `equipmentQuantity.${string}`
  | `replaces.${string}`
  | `prereq.${string}`
  | `cantrips.${string}`
  | `known.${string}`
  | `gear.${string}`
  | `always.${string}`;

export type HomebrewField =
  | 'name'
  | 'description'
  | 'castingTime'
  | 'range'
  | 'duration'
  | 'material'
  | 'weight'
  | 'valueAmount'
  | 'bundle'
  | 'by'
  | 'charges'
  | 'level'
  | 'script'
  | 'speakers'
  | 'prerequisite'
  | 'parent'
  | 'ownerClass'
  | 'subclassTitle'
  | 'title'
  | 'subclassLevel'
  | 'startsAt'
  | 'known'
  | 'castingFocus'
  | 'bookStart'
  | 'bookPerLevel'
  | 'goldDice'
  | 'goldTimes'
  | 'proficiencies'
  | 'multiclassProficiencies'
  | 'replacesFeatures'
  | 'effects'
  | RecoveryFormTextField
  | GearFormTextField
  | Coin
  | RequirementField
  | RowField
  | SpellLineField
  | SummonsField
  | CreatureField;

export type HomebrewFormIssues = Partial<Record<HomebrewField, FieldIssue>>;

export type HomebrewRefusal = 'noOwner' | 'tooManyClasses' | 'invalid';

export function hasIssue(issues: HomebrewFormIssues, fields: readonly HomebrewField[]): boolean {
  return fields.some((field) => issues[field] !== undefined);
}

export type Parsed<R> = { ok: true; entry: R } | { ok: false; issues: HomebrewFormIssues; refusal: HomebrewRefusal | null };

export interface HomebrewStamp {
  id: string;
  packId: string;
  createdAt: number;
  updatedAt: number;
}

export const NONE: FieldResult<null> = { ok: true, value: null };

export function parseName(text: string): FieldResult<Name> {
  return parseNameField(plainLine(text));
}

export function parseRequiredText(text: string, maxLength: number): FieldResult<string> {
  const value = plainLine(text);
  if (value === '') {
    return { ok: false, issue: { kind: 'noText' } };
  }
  return value.length > maxLength ? { ok: false, issue: { kind: 'tooLong', max: maxLength } } : { ok: true, value };
}

export function parseOptionalText(text: string, maxLength: number): FieldResult<string | null> {
  return plainLine(text) === '' ? NONE : parseRequiredText(text, maxLength);
}

export function parseOptionalWeight(text: string): FieldResult<number | null> {
  return text.trim() === '' ? NONE : parseWeightField(text);
}

export function weightText(hundredths: number | null): string {
  return hundredths === null ? '' : formatHundredths(hundredths);
}

export function valueText(value: ItemValue | null): { valueAmount: string; valueCoin: Coin } {
  return { valueAmount: value === null ? '' : String(value.amount), valueCoin: value?.coin ?? 'gp' };
}

// The value is for the whole bundle, so one piece of it has to fit too.
export function parseValue(amountText: string, coin: Coin, bundle: FieldResult<number>): FieldResult<ItemValue | null> {
  if (amountText.trim() === '') {
    return NONE;
  }
  const amount = parseNumberField(amountText, ITEM_LIMITS.valueAmount);
  if (!amount.ok) {
    return amount;
  }
  const value = { amount: amount.value, coin };
  return bundle.ok && pieceValue(value, bundle.value).amount > ITEM_LIMITS.valueAmount.max
    ? { ok: false, issue: { kind: 'pieceValue' } }
    : { ok: true, value };
}

function blockIssue(block: TextBlock): FieldIssue | null {
  switch (block.kind) {
    case 'paragraph':
      return block.text.length > PACK_LIMITS.paragraphMaxLength
        ? { kind: 'paragraphTooLong', max: PACK_LIMITS.paragraphMaxLength }
        : null;
    case 'list':
      if (block.items.length > PACK_LIMITS.listItemsMax) {
        return { kind: 'tooManyListItems', max: PACK_LIMITS.listItemsMax };
      }
      return block.items.some((item) => item.length > PACK_LIMITS.listItemMaxLength)
        ? { kind: 'listItemTooLong', max: PACK_LIMITS.listItemMaxLength }
        : null;
    case 'table':
      return null;
  }
}

export function parseDescription(text: string): FieldResult<TextBlock[]> {
  const blocks = blocksFromText(text);
  if (blocks.length > PACK_LIMITS.blocksMax) {
    return { ok: false, issue: { kind: 'tooManyBlocks', max: PACK_LIMITS.blocksMax } };
  }
  for (const block of blocks) {
    const issue = blockIssue(block);
    if (issue !== null) {
      return { ok: false, issue };
    }
  }
  return entryTextLength(blocks) > PACK_LIMITS.entryTextMax
    ? { ok: false, issue: { kind: 'tooLong', max: PACK_LIMITS.entryTextMax } }
    : { ok: true, value: blocks };
}

export function issuesOf(results: Partial<Record<HomebrewField, FieldResult<unknown>>>): HomebrewFormIssues {
  const issues: HomebrewFormIssues = {};
  for (const [field, result] of Object.entries(results) as [HomebrewField, FieldResult<unknown> | undefined][]) {
    if (result !== undefined && !result.ok) {
      issues[field] = result.issue;
    }
  }
  return issues;
}

// An edited entry keeps what the form doesn't show: its source, facts and effects.
export function entryBase(stamp: HomebrewStamp, name: string, text: TextBlock[], kept: EntryBase | null): EntryBase {
  return {
    id: stamp.id,
    name,
    edition: HOMEBREW_EDITION,
    source: kept?.source ?? { book: HOMEBREW_BOOK, page: null },
    facts: kept?.facts ?? [],
    text,
    rule: null,
    effects: kept?.effects ?? [],
  };
}

export function rowOf<T extends EntryType>(type: T, stamp: HomebrewStamp) {
  return { id: stamp.id, packId: stamp.packId, type, createdAt: stamp.createdAt, updatedAt: stamp.updatedAt };
}

export function refused(issues: HomebrewFormIssues, refusal: HomebrewRefusal | null = null): { ok: false; issues: HomebrewFormIssues; refusal: HomebrewRefusal | null } {
  return { ok: false, issues, refusal };
}

export interface HomebrewRow<T extends EntryType> {
  id: string;
  packId: string;
  type: T;
  entry: EntryOf<T>;
  createdAt: number;
  updatedAt: number;
}

export function made<T extends EntryType>(type: T, stamp: HomebrewStamp, entry: EntryOf<T>): Parsed<HomebrewRow<T>> {
  return { ok: true, entry: { ...rowOf(type, stamp), entry } };
}

export function slugOfStamp(stamp: HomebrewStamp, type: EntryType): string {
  return stamp.id.slice(entryIdPrefix(stamp.packId, type).length);
}
