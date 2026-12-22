import type { TFunction } from 'i18next';
import type { TextBlock } from '@/domain/pack';

export const PRINT_PAGES = ['main', 'gear', 'spells', 'features', 'companions', 'spellDetails', 'featureDetails'] as const;

export type PrintPageId = (typeof PRINT_PAGES)[number];

export const PRINT_PAGE_DEFAULTS: Readonly<Record<PrintPageId, boolean>> = {
  main: true,
  gear: true,
  spells: true,
  features: true,
  companions: true,
  spellDetails: false,
  featureDetails: false,
};

// An empty circle or box, a filled one, or a doubled one (expertise, always prepared).
export type PrintMark = 'empty' | 'filled' | 'double';

// An empty value, here or on a stat, is a blank the player fills in by hand.
export interface PrintField {
  label: string;
  value: string;
}

// Text to read, not to fill in: the label, with its colon when there is text, in bold and the text after it. An indented
// entry sits under the one before, as a state's options under the state.
export interface PrintEntry {
  label: string;
  text: string;
  indent: number;
}

export interface PrintStat {
  label: string;
  value: string;
  note: string | null;
}

export type PrintCell = { kind: 'text'; text: string } | { kind: 'mark'; mark: PrintMark };

export interface PrintColumn {
  label: string;
  align: 'start' | 'center' | 'end';
}

export interface PrintRow {
  cells: PrintCell[];
  indent: number;
}

// `count` empty boxes to tick in pencil, or for a tally (a pool such as Lay on Hands) one blank to write in, "of count".
export interface PrintBoxRow {
  label: string;
  count: number;
  tally: boolean;
  note: string | null;
}

// A label and `count` empty boxes, set with the other groups on one line.
export interface PrintBoxGroup {
  label: string;
  count: number;
}

export interface PrintListItem {
  text: string;
  detail: string | null;
}

export type PrintBlock =
  | { kind: 'fields'; fields: PrintField[] }
  | { kind: 'entries'; entries: PrintEntry[] }
  | { kind: 'stats'; stats: PrintStat[] }
  | { kind: 'table'; columns: PrintColumn[]; rows: PrintRow[] }
  | { kind: 'boxes'; rows: PrintBoxRow[] }
  | { kind: 'boxGroups'; groups: PrintBoxGroup[]; separator: string }
  | { kind: 'list'; title: string | null; items: PrintListItem[] }
  | { kind: 'text'; blocks: TextBlock[] };

// Sections the PDF sets across the whole page width.
export const IDENTITY_SECTION = 'identity';
export const ABILITIES_SECTION = 'abilities';
export const ITEMS_SECTION = 'items';

export interface PrintSection {
  id: string;
  title: string | null;
  subtitle: string | null;
  blocks: PrintBlock[];
}

export interface PrintPage {
  id: PrintPageId;
  title: string;
  sections: PrintSection[];
}

export interface PrintDocument {
  title: string;
  pages: PrintPage[];
}

export function section(id: string, title: string | null, blocks: PrintBlock[], subtitle: string | null = null): PrintSection {
  return { id, title, subtitle, blocks };
}

export function text(value: string): PrintCell {
  return { kind: 'text', text: value };
}

export function mark(value: PrintMark): PrintCell {
  return { kind: 'mark', mark: value };
}

export function row(cells: PrintCell[], indent = 0): PrintRow {
  return { cells, indent };
}

export function boxRow(label: string, count: number, note: string | null = null, tally = false): PrintBoxRow {
  return { label, count, tally, note };
}

export function paragraphs(value: string, lead: string | null = null): TextBlock[] {
  const lines = value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');
  return lines.map((line, index) => ({ kind: 'paragraph', lead: index === 0 ? lead : null, text: line }));
}

export function entry(name: string, text: string, t: TFunction, indent = 0): PrintEntry {
  return { label: text === '' ? name : t('print.entryLabel', { name }), text, indent };
}

export function column(label: string, align: PrintColumn['align'] = 'start'): PrintColumn {
  return { label, align };
}
