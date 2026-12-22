import { ABILITIES_SECTION, IDENTITY_SECTION, ITEMS_SECTION, type PrintDocument, type PrintPage, type PrintPageId, type PrintSection } from '../sheetModel';
import { SECTION_GAP, sectionPieces, textPieces, type Context } from './blocks';
import { baselineOf, lineHeight, shift, SIZES, type LayoutStyle, type Measure, type Op, type Piece } from './drawing';

export const A4: { readonly width: number; readonly height: number } = { width: 595.28, height: 841.89 };

const MARGIN = 28;
const COLUMN_GAP = 14;
const FOOTER_BASELINE = A4.height - 18;
export const CONTENT_BOTTOM = A4.height - 32;
const CONTENT_WIDTH = A4.width - 2 * MARGIN;

// Sections listed as wide span the page above or between the columns.
const PAGE_LAYOUTS: Readonly<Record<PrintPageId, { columns: number; wide: readonly string[] }>> = {
  main: { columns: 3, wide: [IDENTITY_SECTION, ABILITIES_SECTION] },
  gear: { columns: 2, wide: [ITEMS_SECTION] },
  spells: { columns: 1, wide: [] },
  features: { columns: 2, wide: [] },
  companions: { columns: 2, wide: [] },
  spellDetails: { columns: 2, wide: [] },
  featureDetails: { columns: 2, wide: [] },
};

export interface LayoutOptions {
  style: LayoutStyle;
  notices: readonly string[];
}

export interface Band {
  columns: number;
  sections: PrintSection[];
}

export function bandsOf(page: PrintPage): Band[] {
  const { columns, wide } = PAGE_LAYOUTS[page.id];
  const bands: Band[] = [];
  for (const found of page.sections) {
    const count = wide.includes(found.id) ? 1 : columns;
    const last = bands.at(-1);
    if (last?.columns === count) {
      last.sections.push(found);
    } else {
      bands.push({ columns: count, sections: [found] });
    }
  }
  return bands;
}

function columnWidth(columns: number): number {
  return (CONTENT_WIDTH - (columns - 1) * COLUMN_GAP) / columns;
}

function sheetTopOf(style: LayoutStyle): number {
  return MARGIN + lineHeight(SIZES.page * style.headingScale) + 6;
}

function chainHeight(pieces: readonly Piece[], start: number): number {
  let height = 0;
  for (let index = start; index < pieces.length; index++) {
    const current = pieces[index];
    if (current === undefined) {
      break;
    }
    height += (index === start ? 0 : current.gapBefore) + current.height;
    if (!current.keepWithNext) {
      break;
    }
  }
  return height;
}

// The height a piece and the pieces it keeps with need at the top of a column, below its repeated table header.
function heightAtTop(pieces: readonly Piece[], index: number): number {
  const found = pieces[index];
  const header = found?.header ?? null;
  return (header === null || found === undefined ? 0 : header.height + found.gapBefore) + chainHeight(pieces, index);
}

export interface Placement {
  piece: Piece;
  column: number;
  y: number;
  newSheet: boolean;
}

// Columns fill top to bottom up to `bottom`, left to right; then the band goes on at `sheetTop` of a new sheet,
// where the columns may use the whole page. A piece that starts a new column gets its table header again. Only a
// chain taller than a whole column is placed where it doesn't fit, and may then break.
export function placeBand(pieces: readonly Piece[], columns: number, top: number, sheetTop: number, bottom: number): Placement[] {
  const placements: Placement[] = [];
  let bandTop = top;
  let limit = bottom;
  let column = 0;
  let y = bandTop;
  let empty = true;
  let newSheet = false;
  let chained = false;
  const nextColumn = () => {
    column += 1;
    if (column === columns) {
      column = 0;
      bandTop = sheetTop;
      limit = CONTENT_BOTTOM;
      newSheet = true;
    }
    y = bandTop;
    empty = true;
  };
  const place = (found: Piece) => {
    const gap = empty ? 0 : found.gapBefore;
    placements.push({ piece: found, column, y: y + gap, newSheet });
    y += gap + found.height;
    empty = false;
    newSheet = false;
  };
  pieces.forEach((found, index) => {
    if (chained) {
      place(found);
      chained = found.keepWithNext;
      return;
    }
    const needed = () => (empty ? heightAtTop(pieces, index) : found.gapBefore + chainHeight(pieces, index));
    while (y + needed() > limit && !(empty && bandTop === sheetTop)) {
      nextColumn();
    }
    const fits = y + needed() <= limit;
    if (empty && found.header !== null) {
      place(found.header);
    }
    place(found);
    chained = fits && found.keepWithNext;
  });
  return placements;
}

const BALANCE_STEPS = 16;

// The lowest bottom that still keeps a band on its sheet, so its columns end at about the same height.
export function balancedBottom(pieces: readonly Piece[], columns: number, top: number, sheetTop: number): number {
  const fits = (bottom: number) => !placeBand(pieces, columns, top, sheetTop, bottom).some((placement) => placement.newSheet);
  if (columns === 1 || !fits(CONTENT_BOTTOM)) {
    return CONTENT_BOTTOM;
  }
  const tallest = Math.max(...pieces.map((_, index) => heightAtTop(pieces, index)));
  let low = Math.min(CONTENT_BOTTOM, top + tallest);
  let high = CONTENT_BOTTOM;
  for (let step = 0; step < BALANCE_STEPS; step++) {
    const middle = (low + high) / 2;
    if (fits(middle)) {
      high = middle;
    } else {
      low = middle;
    }
  }
  return high;
}

interface Sheet {
  title: string;
  ops: Op[];
}

class Flow {
  readonly sheets: Sheet[] = [];
  private top = 0;
  private fresh = true;

  constructor(
    private readonly style: LayoutStyle,
    private readonly measure: Measure,
  ) {}

  private get sheetTop(): number {
    return sheetTopOf(this.style);
  }

  startSheet(title: string): void {
    const size = SIZES.page * this.style.headingScale;
    const ruleY = MARGIN + lineHeight(size) + 2;
    this.sheets.push({
      title,
      ops: [
        { kind: 'text', x: MARGIN, y: baselineOf(MARGIN, size), text: title, font: 'heading', size },
        { kind: 'line', x1: MARGIN, y1: ruleY, x2: A4.width - MARGIN, y2: ruleY, width: 1 },
      ],
    });
    this.top = this.sheetTop;
    this.fresh = true;
  }

  private get current(): Sheet {
    const sheet = this.sheets.at(-1);
    if (sheet === undefined) {
      throw new Error('No sheet started.');
    }
    return sheet;
  }

  flow(pieces: readonly Piece[], columns: number): void {
    if (pieces.length === 0) {
      return;
    }
    const width = columnWidth(columns);
    const top = this.fresh ? this.top : this.top + SECTION_GAP;
    const bottom = balancedBottom(pieces, columns, top, this.sheetTop);
    let end = top;
    for (const { piece: found, column, y, newSheet } of placeBand(pieces, columns, top, this.sheetTop, bottom)) {
      if (newSheet) {
        this.startSheet(this.current.title);
        end = this.top;
      }
      this.current.ops.push(...shift(found.ops, MARGIN + column * (width + COLUMN_GAP), y));
      end = Math.max(end, y + found.height);
    }
    this.top = end;
    this.fresh = false;
  }

  pages(title: string): Op[][] {
    const total = this.sheets.length;
    return this.sheets.map((sheet, index) => {
      const number = `${String(index + 1)} / ${String(total)}`;
      const numberX = A4.width - MARGIN - this.measure.width(number, 'body', SIZES.footer);
      return [
        ...sheet.ops,
        { kind: 'text', x: MARGIN, y: FOOTER_BASELINE, text: title, font: 'body', size: SIZES.footer },
        { kind: 'text', x: numberX, y: FOOTER_BASELINE, text: number, font: 'body', size: SIZES.footer },
      ];
    });
  }
}

export function layoutDocument(document: PrintDocument, measure: Measure, { style, notices }: LayoutOptions): Op[][] {
  const flow = new Flow(style, measure);
  const contextOf = (columns: number): Context => ({ width: columnWidth(columns), height: CONTENT_BOTTOM - sheetTopOf(style), measure, style });
  for (const page of document.pages) {
    flow.startSheet(page.title);
    for (const band of bandsOf(page)) {
      const context = contextOf(band.columns);
      flow.flow(
        band.sections.flatMap((found) => sectionPieces(found, context)),
        band.columns,
      );
    }
  }
  if (flow.sheets.length === 0) {
    flow.startSheet('');
  }
  flow.flow(
    textPieces(
      notices.map((notice) => ({ kind: 'paragraph', lead: null, text: notice })),
      contextOf(1),
      SIZES.notice,
    ),
    1,
  );
  return flow.pages(document.title);
}
