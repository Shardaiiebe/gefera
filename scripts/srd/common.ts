import type { ItemValue } from '@/domain/inventory';
import type { EntryBase, EntryType, Fact, TextBlock } from '@/domain/pack';
import type { Ability } from '@/rules/abilities';
import type { RawCost } from './source.ts';

export const SRD_ID = 'srd-5.1';
export const SRD_BOOK = 'SRD 5.1';

export function srdId(type: EntryType, slug: string): string {
  return `${SRD_ID}:${type}:${slug}`;
}

export function entryBase(type: EntryType, slug: string, name: string, facts: Fact[], text: TextBlock[]): EntryBase {
  const source = { book: SRD_BOOK, page: null };
  return { id: srdId(type, slug), name, edition: '2014', source, facts, text, rule: null, effects: [] };
}

export const ABILITY_NAMES = {
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma',
} as const satisfies Record<Ability, string>;

export function abilityName(index: string): string {
  const name = (ABILITY_NAMES as Record<string, string | undefined>)[index];
  if (name === undefined) {
    throw new Error(`Unknown ability ${index}.`);
  }
  return name;
}

export function valueOf(cost: RawCost): ItemValue {
  return { amount: cost.quantity, coin: cost.unit };
}

export function hundredths(pounds: number | undefined): number | null {
  return pounds === undefined ? null : Math.round(pounds * 100);
}

export function fact(label: string, value: string): Fact {
  return { label, value };
}

export function sentenceCase(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function joinList(items: readonly string[], conjunction = 'and'): string {
  if (items.length <= 2) {
    return items.join(` ${conjunction} `);
  }
  return `${items.slice(0, -1).join(', ')}, ${conjunction} ${items.at(-1) ?? ''}`;
}
