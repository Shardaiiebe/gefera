import type { TextBlock } from './pack';

const LIST_MARK = '- ';

// Pack text refuses control characters, so pasted whitespace ones become spaces and the others are dropped.
export function plainLine(text: string): string {
  return text.replace(/[\t\v\f\u0085]/g, ' ').replace(/\p{Cc}/gu, '').trim();
}

const LINE_BREAK = /\r\n|[\n\r\v\f\u0085\u2028\u2029]/;

export function plainLines(text: string): string[] {
  return text.split(LINE_BREAK).map(plainLine).filter((line) => line !== '');
}

function lineGroups(text: string): string[][] {
  const groups: string[][] = [];
  let current: string[] = [];
  for (const line of text.split(LINE_BREAK).map(plainLine)) {
    if (line !== '') {
      current.push(line);
    } else if (current.length > 0) {
      groups.push(current);
      current = [];
    }
  }
  if (current.length > 0) {
    groups.push(current);
  }
  return groups;
}

export function blocksFromText(text: string): TextBlock[] {
  return lineGroups(text).map((group) =>
    group.every((line) => line.startsWith(LIST_MARK))
      ? { kind: 'list', items: group.map((line) => line.slice(LIST_MARK.length).trim()) }
      : { kind: 'paragraph', lead: null, text: group.join('\n') },
  );
}

function textOfBlock(block: TextBlock): string {
  switch (block.kind) {
    case 'paragraph':
      return block.lead === null ? block.text : `${block.lead} ${block.text}`;
    case 'list':
      return block.items.map((item) => `${LIST_MARK}${item}`).join('\n');
    case 'table':
      return [block.header, ...block.rows].map((row) => row.join(' | ')).join('\n');
  }
}

export function textFromBlocks(blocks: readonly TextBlock[]): string {
  return blocks.map(textOfBlock).join('\n\n');
}
