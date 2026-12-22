import type { TextBlock } from '@/domain/pack';
import type { PrintBlock, PrintBoxGroup, PrintBoxRow, PrintColumn, PrintEntry, PrintField, PrintListItem, PrintMark, PrintRow, PrintSection, PrintStat } from '../sheetModel';
import { baselineOf, lineHeight, piece, shift, SIZES, type LayoutStyle, type Measure, type Op, type Piece } from './drawing';
import type { FontRole } from './fontFaces';
import { wrapClipped, wrapRuns, wrapText, type Run } from './wrap';

export const SECTION_GAP = 10;
export const BULLET = '•';
const CELL_GAP = 8;
const FIELD_MIN_WIDTH = 64;
const FIELD_SLOT = 13;
const STAT_MIN_WIDTH = 46;
const STAT_GAP = 5;
const MARK_COLUMN = 12;
const CELL_PADDING = 2;
const INDENT = 8;
const BOX = 8;
const BOX_STEP = BOX + 2.5;
const LABEL_GAP = 4;
const TALLY_FROM = 21;
const TALLY_WIDTH = 34;
const BULLET_INDENT = 8;
const ENTRY_GAP = 1.5;
const THIN = 0.4;
const RULE = 0.6;
const HEADER_LINES = 2;
const SHORT_BLOCK_SHARE = 0.25;

// `height` is the tallest a column can be, on a sheet of its own.
export interface Context {
  width: number;
  height: number;
  measure: Measure;
  style: LayoutStyle;
}

function keptTogetherIfShort(pieces: readonly Piece[], { height }: Context): Piece[] {
  const total = pieces.reduce((sum, found) => sum + found.gapBefore + found.height, 0);
  return pieces.map((found, index) => (total <= height * SHORT_BLOCK_SHARE && index < pieces.length - 1 ? { ...found, keepWithNext: true } : found));
}

function textOp(x: number, top: number, text: string, font: FontRole, size: number): Op {
  return { kind: 'text', x, y: baselineOf(top, size), text, font, size };
}

function centered(x: number, width: number, top: number, text: string, font: FontRole, size: number, { measure }: Context): Op {
  return textOp(x + (width - measure.width(text, font, size)) / 2, top, text, font, size);
}

function lines(texts: readonly string[], x: number, top: number, font: FontRole, size: number): Op[] {
  return texts.map((text, index) => textOp(x, top + index * lineHeight(size), text, font, size));
}

export function markOps(mark: PrintMark, x: number, y: number): Op[] {
  const dot: Op = { kind: 'circle', x, y, radius: 3, line: RULE, filled: mark !== 'empty' };
  return mark === 'double' ? [dot, { kind: 'circle', x, y, radius: 4.6, line: RULE, filled: false }] : [dot];
}

export function sectionHeader(section: PrintSection, context: Context): Piece | null {
  if (section.title === null && section.subtitle === null) {
    return null;
  }
  const { width, measure, style } = context;
  const titleSize = SIZES.title * style.headingScale;
  const titles = section.title === null ? [] : wrapText(section.title, 'heading', titleSize, width, measure);
  const subtitles = section.subtitle === null ? [] : wrapText(section.subtitle, 'body', SIZES.small, width, measure);
  const titleHeight = titles.length * lineHeight(titleSize);
  const ruleY = titleHeight + subtitles.length * lineHeight(SIZES.small) + 1.5;
  return piece(
    ruleY + 3,
    [
      ...lines(titles, 0, 0, 'heading', titleSize),
      ...lines(subtitles, 0, titleHeight, 'body', SIZES.small),
      { kind: 'line', x1: 0, y1: ruleY, x2: width, y2: ruleY, width: RULE },
    ],
    { keepWithNext: true },
  );
}

export function fieldColumns(fields: readonly PrintField[], { width, measure }: Context): number {
  const most = Math.min(fields.length, Math.floor((width + CELL_GAP) / (FIELD_MIN_WIDTH + CELL_GAP)));
  for (let count = most; count > 1; count--) {
    const cell = (width - (count - 1) * CELL_GAP) / count;
    const fits = fields.every(
      ({ label, value }) =>
        measure.width(label, 'body', SIZES.small) <= cell &&
        (value === '' ? FIELD_MIN_WIDTH <= cell : wrapText(value, 'body', SIZES.body, cell, measure).length <= 2),
    );
    if (fits) {
      return count;
    }
  }
  return 1;
}

interface FieldCell {
  slots: Op[][];
  labels: string[];
}

function fieldCell({ label, value }: PrintField, width: number, measure: Measure): FieldCell {
  const values = wrapText(value, 'body', SIZES.body, width, measure);
  return {
    slots: (values.length === 0 ? [''] : values).map((text): Op[] => [
      ...(text === '' ? [] : [{ kind: 'text', x: 0, y: FIELD_SLOT - 3.5, text, font: 'body', size: SIZES.body } satisfies Op]),
      { kind: 'line', x1: 0, y1: FIELD_SLOT - 1, x2: width, y2: FIELD_SLOT - 1, width: THIN },
    ]),
    labels: wrapText(label, 'body', SIZES.small, width, measure),
  };
}

function labelHeight(cell: FieldCell): number {
  return cell.labels.length * lineHeight(SIZES.small);
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    result.push(items.slice(start, start + size));
  }
  return result;
}

function fieldLinePieces(cell: FieldCell): Piece[] {
  return cell.slots.map((ops, index) =>
    index < cell.slots.length - 1 ? piece(FIELD_SLOT, ops) : piece(FIELD_SLOT + labelHeight(cell) + 2, [...ops, ...lines(cell.labels, 0, FIELD_SLOT, 'body', SIZES.small)]),
  );
}

function fieldPieces(fields: readonly PrintField[], context: Context): Piece[] {
  const count = fieldColumns(fields, context);
  const width = (context.width - (count - 1) * CELL_GAP) / count;
  const rows = chunks(fields, count).flatMap((rowFields) => {
    const cells = rowFields.map((field) => fieldCell(field, width, context.measure));
    const height = Math.max(...cells.map((cell) => cell.slots.length * FIELD_SLOT + labelHeight(cell))) + 2;
    const [only] = cells;
    if (cells.length === 1 && only !== undefined && height > context.height) {
      return fieldLinePieces(only);
    }
    return [
      piece(
        height,
        cells.flatMap((cell, index) =>
          shift(
            [...cell.slots.flatMap((ops, slot) => shift(ops, 0, slot * FIELD_SLOT)), ...lines(cell.labels, 0, cell.slots.length * FIELD_SLOT, 'body', SIZES.small)],
            index * (width + CELL_GAP),
            0,
          ),
        ),
      ),
    ];
  });
  return keptTogetherIfShort(rows, context);
}

function statPieces(stats: readonly PrintStat[], context: Context): Piece[] {
  const { width, measure, style } = context;
  const count = Math.max(1, Math.min(stats.length, Math.floor((width + STAT_GAP) / (STAT_MIN_WIDTH + STAT_GAP))));
  const box = (width - (count - 1) * STAT_GAP) / count;
  const valueSize = SIZES.stat * style.headingScale;
  const rows = chunks(stats, count).map((rowStats) => {
    const labels = rowStats.map((stat) => wrapText(stat.label, 'body', SIZES.small, box - 4, measure));
    const labelsHeight = Math.max(...labels.map((found) => found.length)) * lineHeight(SIZES.small);
    const hasNote = rowStats.some((stat) => stat.note !== null);
    const valueTop = 3 + labelsHeight;
    const noteTop = valueTop + lineHeight(valueSize);
    const height = noteTop + (hasNote ? 14 : 2);
    const ops = rowStats.flatMap((stat, index): Op[] => {
      const x = index * (box + STAT_GAP);
      const noteWidth = Math.min(box - 10, 28);
      return [
        { kind: 'rect', x, y: 0, width: box, height, radius: 3, line: RULE * 1.3 },
        ...(labels[index] ?? []).map((text, line) => centered(x, box, 2 + line * lineHeight(SIZES.small), text, 'body', SIZES.small, context)),
        ...(stat.value === '' ? [] : [centered(x, box, valueTop, stat.value, 'heading', valueSize, context)]),
        ...(stat.note === null
          ? []
          : [
              { kind: 'rect', x: x + (box - noteWidth) / 2, y: noteTop, width: noteWidth, height: 11, radius: 5.5, line: RULE } satisfies Op,
              centered(x, box, noteTop + 0.5, stat.note, 'body', SIZES.statNote, context),
            ]),
      ];
    });
    return piece(height + STAT_GAP, ops);
  });
  return keptTogetherIfShort(rows, context);
}

export function columnWidths(columns: readonly PrintColumn[], rows: readonly PrintRow[], { width, measure }: Context): number[] {
  const isMark = columns.map((_, index) => rows.length > 0 && rows.every((row) => cellText(row, index) === ''));
  const firstText = firstTextColumn(columns, rows);
  const natural = columns.map((column, index) => {
    if (isMark[index] === true) {
      return Math.max(MARK_COLUMN, measure.width(column.label, 'bold', SIZES.small) + 2 * CELL_PADDING);
    }
    const cells = rows.map((row) => measure.width(cellText(row, index), 'body', SIZES.table) + (index === firstText ? row.indent * INDENT : 0));
    return Math.max(measure.width(column.label, 'bold', SIZES.small), ...cells) + 2 * CELL_PADDING;
  });
  const fixed = natural.reduce((sum, value, index) => (isMark[index] === true ? sum + value : sum), 0);
  const scale = fixed > width ? width / fixed : 1;
  const flexible = natural.map((value, index) => ({ value, index })).filter(({ index }) => isMark[index] !== true);
  const widths = natural.map((value, index) => (isMark[index] === true ? value * scale : value));
  let room = width - fixed * scale;
  const open = [...flexible].sort((a, b) => a.value - b.value);
  while (open.length > 0) {
    const share = room / open.length;
    const smallest = open[0];
    if (smallest !== undefined && smallest.value <= share) {
      widths[smallest.index] = smallest.value;
      room -= smallest.value;
      open.shift();
      continue;
    }
    for (const { index } of open) {
      widths[index] = share;
    }
    room = 0;
    open.length = 0;
  }
  const first = flexible[0];
  if (first !== undefined && room > 0) {
    widths[first.index] = (widths[first.index] ?? 0) + room;
  }
  return widths;
}

function cellText(row: PrintRow, index: number): string {
  const cell = row.cells[index];
  return cell?.kind === 'text' ? cell.text : '';
}

function firstTextColumn(columns: readonly PrintColumn[], rows: readonly PrintRow[]): number {
  return columns.findIndex((_, index) => rows.some((row) => cellText(row, index) !== ''));
}

function alignedX(align: PrintColumn['align'], x: number, width: number, textWidth: number, indent: number): number {
  switch (align) {
    case 'end':
      return x + width - CELL_PADDING - textWidth;
    case 'center':
      return x + (width - textWidth) / 2;
    default:
      return x + CELL_PADDING + indent;
  }
}

function headerPiece(columns: readonly PrintColumn[], widths: readonly number[], starts: readonly number[], { measure }: Context): Piece | null {
  if (columns.every((column) => column.label === '')) {
    return null;
  }
  const labels = columns.map((column, index) => wrapClipped(column.label, 'bold', SIZES.small, (widths[index] ?? 0) - 2 * CELL_PADDING, measure, HEADER_LINES));
  const count = Math.max(1, ...labels.map((found) => found.length));
  const height = count * lineHeight(SIZES.small) + 2;
  const tableWidth = widths.reduce((sum, value) => sum + value, 0);
  return piece(
    height + 1,
    [
      ...columns.flatMap((column, index) => {
        const texts = labels[index] ?? [];
        return texts.map((text, line) =>
          textOp(
            alignedX(column.align, starts[index] ?? 0, widths[index] ?? 0, measure.width(text, 'bold', SIZES.small), 0),
            (count - texts.length + line) * lineHeight(SIZES.small),
            text,
            'bold',
            SIZES.small,
          ),
        );
      }),
      { kind: 'line', x1: 0, y1: height, x2: tableWidth, y2: height, width: RULE },
    ],
    { keepWithNext: true },
  );
}

function tablePieces(columns: readonly PrintColumn[], rows: readonly PrintRow[], context: Context): Piece[] {
  if (rows.length === 0) {
    return [];
  }
  const { measure } = context;
  const widths = columnWidths(columns, rows, context);
  const starts = widths.map((_, index) => widths.slice(0, index).reduce((sum, value) => sum + value, 0));
  const tableWidth = widths.reduce((sum, value) => sum + value, 0);
  const firstText = firstTextColumn(columns, rows);
  const header = headerPiece(columns, widths, starts, context);
  const rowHeight = lineHeight(SIZES.table);
  const rule = (y: number): Op => ({ kind: 'line', x1: 0, y1: y, x2: tableWidth, y2: y, width: THIN * 0.75 });
  const rowPieces = rows.flatMap((row) => {
    const cells = columns.map((column, index): Op[][] => {
      const cell = row.cells[index];
      const x = starts[index] ?? 0;
      const width = widths[index] ?? 0;
      if (cell === undefined) {
        return [];
      }
      if (cell.kind === 'mark') {
        return [markOps(cell.mark, x + width / 2, 1 + rowHeight / 2)];
      }
      const indent = index === firstText ? row.indent * INDENT : 0;
      return wrapText(cell.text, 'body', SIZES.table, width - 2 * CELL_PADDING - indent, measure).map((text) => [
        textOp(alignedX(column.align, x, width, measure.width(text, 'body', SIZES.table), indent), 1, text, 'body', SIZES.table),
      ]);
    });
    const count = Math.max(1, ...cells.map((cell) => cell.length));
    const lineOps = Array.from({ length: count }, (_, line) => cells.flatMap((cell) => cell[line] ?? []));
    const height = count * rowHeight + 3;
    if (height <= context.height - (header?.height ?? 0)) {
      return [piece(height, [...lineOps.flatMap((ops, line) => shift(ops, 0, line * rowHeight)), rule(height - 0.5)], { header })];
    }
    return lineOps.map((ops, line) => (line < count - 1 ? piece(rowHeight, ops, { header }) : piece(rowHeight + 3, [...ops, rule(rowHeight + 2.5)], { header })));
  });
  return header === null ? rowPieces : [header, ...rowPieces];
}

function boxesOps(count: number, x: number, top: number, perLine: number): Op[] {
  return Array.from({ length: count }, (_, index): Op => ({
    kind: 'rect',
    x: x + (index % perLine) * BOX_STEP,
    y: top + Math.floor(index / perLine) * BOX_STEP,
    width: BOX,
    height: BOX,
    radius: 0,
    line: RULE,
  }));
}

function boxesWidth(perLine: number): number {
  return perLine * BOX_STEP - (BOX_STEP - BOX);
}

export type BoxForm = { kind: 'none' } | { kind: 'boxes'; perLine: number; lines: number } | { kind: 'tally' };

export function boxForm({ count, tally }: Pick<PrintBoxRow, 'count' | 'tally'>, width: number): BoxForm {
  if (count <= 0) {
    return { kind: 'none' };
  }
  if (tally || count >= TALLY_FROM) {
    return { kind: 'tally' };
  }
  const perLine = Math.max(1, Math.min(count, Math.floor((width + BOX_STEP - BOX) / BOX_STEP)));
  return { kind: 'boxes', perLine, lines: Math.ceil(count / perLine) };
}

function formWidth(form: BoxForm, count: number, measure: Measure): number {
  switch (form.kind) {
    case 'none':
      return 0;
    case 'tally':
      return TALLY_WIDTH + 3 + measure.width(tallyText(count), 'body', SIZES.body);
    case 'boxes':
      return boxesWidth(form.perLine);
  }
}

function tallyText(count: number): string {
  return `/ ${String(count)}`;
}

function formOps(form: BoxForm, count: number, x: number, top: number): Op[] {
  switch (form.kind) {
    case 'none':
      return [];
    case 'tally':
      return [
        { kind: 'rect', x, y: top, width: TALLY_WIDTH, height: BOX + 3, radius: 1, line: RULE },
        textOp(x + TALLY_WIDTH + 3, top + 1, tallyText(count), 'body', SIZES.body),
      ];
    case 'boxes':
      return boxesOps(count, x, top, form.perLine);
  }
}

function formHeight(form: BoxForm): number {
  switch (form.kind) {
    case 'none':
      return 0;
    case 'tally':
      return BOX + 3;
    case 'boxes':
      return form.lines * BOX_STEP - (BOX_STEP - BOX);
  }
}

function boxPieces(rows: readonly PrintBoxRow[], context: Context): Piece[] {
  const { width, measure } = context;
  const labelHeight = lineHeight(SIZES.body);
  const indent = Math.min(width / 2, Math.max(...rows.map((row) => measure.width(row.label, 'body', SIZES.body))) + 6);
  const pieces = rows.map((row) => {
    const inline = boxForm(row, width - indent);
    const fitsInline = inline.kind === 'none' || formWidth(inline, row.count, measure) <= width - indent;
    const labels = wrapText(row.label, 'body', SIZES.body, fitsInline ? indent - 6 : width, measure);
    const form = fitsInline ? inline : boxForm(row, width);
    const formTop = fitsInline ? (labelHeight - formHeight(form)) / 2 : labels.length * labelHeight + 1;
    const below = fitsInline ? Math.max(labels.length * labelHeight, formTop + formHeight(form)) : formTop + formHeight(form) + 2;
    const notes = row.note === null ? [] : wrapText(row.note, 'body', SIZES.small, width, measure);
    return piece(below + notes.length * lineHeight(SIZES.small) + 3, [
      ...lines(labels, 0, 0, 'body', SIZES.body),
      ...formOps(form, row.count, fitsInline ? indent : 0, formTop),
      ...lines(notes, 0, below, 'body', SIZES.small),
    ]);
  });
  return keptTogetherIfShort(pieces, context);
}

// One piece, so the groups never split across columns.
function boxGroupPieces(groups: readonly PrintBoxGroup[], separator: string, { width, measure }: Context): Piece[] {
  const height = lineHeight(SIZES.body);
  const separatorWidth = measure.width(separator, 'body', SIZES.body);
  const ops: Op[] = [];
  let x = 0;
  let line = 0;
  groups.forEach(({ label, count }, index) => {
    const boxes = boxesWidth(count);
    const [shown = ''] = wrapClipped(label, 'body', SIZES.body, width - boxes - LABEL_GAP, measure, 1);
    const labelWidth = measure.width(shown, 'body', SIZES.body);
    if (index > 0) {
      if (x + separatorWidth + labelWidth + LABEL_GAP + boxes <= width) {
        ops.push(textOp(x, line * height, separator, 'body', SIZES.body));
        x += separatorWidth;
      } else {
        x = 0;
        line += 1;
      }
    }
    const top = line * height;
    ops.push(textOp(x, top, shown, 'body', SIZES.body), ...boxesOps(count, x + labelWidth + LABEL_GAP, top + (height - BOX) / 2, count));
    x += labelWidth + LABEL_GAP + boxes;
  });
  return groups.length === 0 ? [] : [piece((line + 1) * height + 3, ops)];
}

function listPieces(title: string | null, items: readonly PrintListItem[], { width, measure }: Context): Piece[] {
  const heading =
    title === null
      ? []
      : [piece(lineHeight(SIZES.body), lines(wrapClipped(title, 'bold', SIZES.body, width, measure, 1), 0, 0, 'bold', SIZES.body), { keepWithNext: true, gapBefore: 3 })];
  return [
    ...heading,
    ...items.map((item) => {
      const texts = wrapText(item.text, 'body', SIZES.body, width, measure);
      const details = item.detail === null ? [] : wrapText(item.detail, 'body', SIZES.small, width - INDENT, measure);
      const textHeight = texts.length * lineHeight(SIZES.body);
      return piece(textHeight + details.length * lineHeight(SIZES.small) + 1.5, [
        ...lines(texts, 0, 0, 'body', SIZES.body),
        ...lines(details, INDENT, textHeight, 'body', SIZES.small),
      ]);
    }),
  ];
}

function runLines(runs: readonly Run[], x: number, size: number, { width, measure }: Context, gapBefore: number): Piece[] {
  return wrapRuns(runs, size, width - x, measure).map((spans, index) =>
    piece(
      lineHeight(size),
      spans.map((span) => textOp(x + span.x, 0, span.text, span.font, size)),
      { gapBefore: index === 0 ? gapBefore : 0 },
    ),
  );
}

function entryPieces(entries: readonly PrintEntry[], context: Context): Piece[] {
  const pieces = entries.flatMap(({ label, text, indent }, index) =>
    runLines(
      [
        { text: label, font: 'bold' },
        { text, font: 'body' },
      ],
      indent * INDENT,
      SIZES.body,
      context,
      index === 0 ? 0 : ENTRY_GAP,
    ),
  );
  return keptTogetherIfShort(pieces, context);
}

export function textPieces(blocks: readonly TextBlock[], context: Context, size: number = SIZES.body): Piece[] {
  return blocks.flatMap((block, index): Piece[] => {
    const gap = index === 0 ? 0 : 3;
    switch (block.kind) {
      case 'paragraph':
        return runLines(
          [...(block.lead === null ? [] : [{ text: block.lead, font: 'bold' as const }]), { text: block.text, font: 'body' }],
          0,
          size,
          context,
          gap,
        );
      case 'list':
        return block.items.flatMap((item, itemIndex) => {
          const itemLines = runLines([{ text: item, font: 'body' }], BULLET_INDENT, size, context, itemIndex === 0 ? gap : 1);
          const [first, ...rest] = itemLines;
          return first === undefined ? [] : [{ ...first, ops: [...first.ops, textOp(1, 0, BULLET, 'body', size)] }, ...rest];
        });
      case 'table': {
        const count = Math.max(block.header.length, ...block.rows.map((cells) => cells.length));
        const pieces = tablePieces(
          Array.from({ length: count }, (_, column) => ({ label: block.header[column] ?? '', align: 'start' as const })),
          block.rows.map((cells) => ({ cells: cells.map((text) => ({ kind: 'text' as const, text })), indent: 0 })),
          context,
        );
        const caption =
          block.caption === null
            ? []
            : runLines([{ text: block.caption, font: 'bold' }], 0, size, context, gap).map((found) => ({ ...found, keepWithNext: pieces.length > 0 }));
        const [first, ...rest] = pieces;
        return first === undefined ? caption : [...caption, { ...first, gapBefore: caption.length === 0 ? gap : 1 }, ...rest];
      }
    }
  });
}

export function blockPieces(block: PrintBlock, context: Context): Piece[] {
  switch (block.kind) {
    case 'fields':
      return fieldPieces(block.fields, context);
    case 'entries':
      return entryPieces(block.entries, context);
    case 'stats':
      return statPieces(block.stats, context);
    case 'table':
      return tablePieces(block.columns, block.rows, context);
    case 'boxes':
      return boxPieces(block.rows, context);
    case 'boxGroups':
      return boxGroupPieces(block.groups, block.separator, context);
    case 'list':
      return listPieces(block.title, block.items, context);
    case 'text':
      return textPieces(block.blocks, context);
  }
}

export function sectionPieces(section: PrintSection, context: Context): Piece[] {
  const header = sectionHeader(section, context);
  const blocks = section.blocks.map((block) => blockPieces(block, context)).filter((pieces) => pieces.length > 0);
  const body = blocks.flatMap((pieces, index) => {
    const [first, ...rest] = pieces;
    return first === undefined ? [] : [{ ...first, gapBefore: index === 0 ? first.gapBefore : Math.max(first.gapBefore, 4) }, ...rest];
  });
  const all = header === null ? body : [header, ...body];
  return all.map((found, index) => ({
    ...found,
    gapBefore: index === 0 ? SECTION_GAP : found.gapBefore,
    keepWithNext: index < all.length - 1 && found.keepWithNext,
  }));
}
