import type { TextBlock } from '@/domain/pack';
import { TYPO_FIXES } from './overrides.ts';

const ABILITY_BEFORE_ROLL =
  /\b(strength|dexterity|constitution|intelligence|wisdom|charisma)(?= (?:\([A-Za-z ]+\) )?(?:saving throws?|checks?|modifiers?|scores?|saves?)\b)/g;

// 5e-bits capitalises glossary terms mid-sentence ("a melee weapon Attack", "on Your Turn"); the SRD doesn't.
const GLOSSARY_CAPITALS =
  /(?<=[a-z,;] )(Your Turn|Bonus Actions?|Long Rests?|Short Rests?|Attack Rolls?|Damage Rolls?|Saving Throws?|Hit Points|Resistance|Unconscious|Restrained|Grappled|Grappling|Attacks?(?! action))\b/g;

function capitalise(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export function cleanText(text: string): string {
  return TYPO_FIXES.reduce((fixed, [typo, fix]) => fixed.replaceAll(typo, fix), text)
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\*\*\*?([^*]+?)\*\*\*?/g, '$1')
    .replace(/\*([^*\s][^*]*?)\*/g, '$1')
    .replace(/(?<!\w)_([^_]+)_(?!\w)/g, '$1')
    .replace(/\s*--\s*/g, (dash) => (dash.trim() === dash ? '—' : ' — '))
    .replace(/\s+/g, ' ')
    .trim()
    .replace(ABILITY_BEFORE_ROLL, (ability: string) => capitalise(ability))
    .replace(GLOSSARY_CAPITALS, (term: string) => term.toLowerCase());
}

const TABLE_SEPARATOR = /^\|?[\s:|-]+\|?$/;
const LEAD = /^\*\*\*?(.+?)\*\*\*?\s*(.*)$/;
const LIST_ITEM = /^[-*] +(.*)$/;
const HEADING = /^#+\s*(.*)$/;
const CAPTION_SUFFIX = /\s*\(table\)$/;
const CAPTION_MAX_LENGTH = 100;

function tableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cleanText(cell));
}

function fitRow(cells: readonly string[], width: number): string[] {
  if (cells.length <= width) {
    return [...cells, ...Array<string>(width - cells.length).fill('')];
  }
  return [...cells.slice(0, width - 1), cells.slice(width - 1).join(' | ')];
}

function captionOf(block: TextBlock | undefined): string | null {
  if (block?.kind !== 'paragraph' || block.lead !== null) {
    return null;
  }
  const isMarked = CAPTION_SUFFIX.test(block.text);
  const looksLikeTitle = block.text.length <= CAPTION_MAX_LENGTH && !/[.:!?]$/.test(block.text);
  return isMarked || looksLikeTitle ? block.text.replace(CAPTION_SUFFIX, '') : null;
}

function blockTexts(block: TextBlock): string[] {
  switch (block.kind) {
    case 'paragraph':
      return [block.text];
    case 'list':
      return block.items;
    case 'table':
      return [...block.header, ...block.rows.flat()];
  }
}

function mapBlockText(block: TextBlock, change: (text: string) => string): TextBlock {
  switch (block.kind) {
    case 'paragraph':
      return { ...block, text: change(block.text) };
    case 'list':
      return { ...block, items: block.items.map(change) };
    case 'table':
      return { ...block, header: block.header.map(change), rows: block.rows.map((row) => row.map(change)) };
  }
}

export function patchBlocks(
  blocks: readonly TextBlock[],
  patches: readonly (readonly [string, string])[],
): TextBlock[] {
  return patches.reduce<TextBlock[]>(
    (patched, [from, to]) => {
      if (!patched.some((block) => blockTexts(block).some((text) => text.includes(from)))) {
        throw new Error(`Text patch "${from}" matches nothing.`);
      }
      return patched.map((block) => mapBlockText(block, (text) => text.replaceAll(from, to)));
    },
    [...blocks],
  );
}

export function toBlocks(lines: readonly string[]): TextBlock[] {
  const blocks: TextBlock[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = (lines[index] ?? '').trim();
    index += 1;
    if (line === '') {
      continue;
    }
    if (line.startsWith('|')) {
      const rows = [tableCells(line)];
      while (index < lines.length && (lines[index] ?? '').trim().startsWith('|')) {
        const next = (lines[index] ?? '').trim();
        index += 1;
        if (!TABLE_SEPARATOR.test(next)) {
          rows.push(tableCells(next));
        }
      }
      const [header = [], ...body] = rows;
      const caption = captionOf(blocks.at(-1));
      if (caption !== null) {
        blocks.pop();
      }
      blocks.push({ kind: 'table', caption, header, rows: body.map((row) => fitRow(row, header.length)) });
      continue;
    }
    const listItem = LIST_ITEM.exec(line);
    if (listItem !== null) {
      const items = [cleanText(listItem[1] ?? '')];
      while (index < lines.length) {
        const next = LIST_ITEM.exec((lines[index] ?? '').trim());
        if (next === null) {
          break;
        }
        items.push(cleanText(next[1] ?? ''));
        index += 1;
      }
      blocks.push({ kind: 'list', items });
      continue;
    }
    const heading = HEADING.exec(line);
    const lead = heading === null ? LEAD.exec(line) : null;
    const leadText = cleanText(lead?.[1] ?? '');
    const rest = cleanText(lead?.[2] ?? '');
    if (lead !== null && rest !== '') {
      blocks.push({ kind: 'paragraph', lead: leadText, text: rest });
    } else {
      blocks.push({
        kind: 'paragraph',
        lead: null,
        text: cleanText(heading?.[1] ?? (lead === null ? line : leadText)),
      });
    }
  }
  return blocks;
}
