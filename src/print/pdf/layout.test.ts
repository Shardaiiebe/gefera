import { describe, expect, it } from 'vitest';
import { boxRow, column, mark, row, section, text, type PrintBlock, type PrintDocument, type PrintPage } from '../sheetModel';
import { blockPieces, boxForm, columnWidths, fieldColumns, sectionPieces, type Context } from './blocks';
import { piece, type Measure, type Op, type Piece } from './drawing';
import { balancedBottom, CONTENT_BOTTOM, layoutDocument, placeBand } from './pageFlow';
import { wrapClipped, wrapRuns, wrapText } from './wrap';

// Every character half the font size wide.
const measure: Measure = { width: (value, _font, size) => value.length * size * 0.5 };
const style = { headingScale: 1 };

function context(width: number, height = 780): Context {
  return { width, height, measure, style };
}

function textsOf(ops: readonly Op[]): string[] {
  return ops.flatMap((op) => (op.kind === 'text' ? [op.text] : []));
}

describe('wrapping', () => {
  it('fills lines greedily and cuts a word wider than the line', () => {
    expect(wrapText('aa bb cc dd', 'body', 10, 25, measure)).toEqual(['aa bb', 'cc dd']);
    expect(wrapText('abcdefghij', 'body', 10, 20, measure)).toEqual(['abcd', 'efgh', 'ij']);
    expect(wrapText('  ', 'body', 10, 20, measure)).toEqual([]);
  });

  it('keeps runs in their own font and places them after each other', () => {
    expect(wrapRuns([{ text: 'Lead.', font: 'bold' }, { text: 'Some text', font: 'body' }], 10, 100, measure)).toEqual([
      [
        { x: 0, text: 'Lead.', font: 'bold' },
        { x: 30, text: 'Some text', font: 'body' },
      ],
    ]);
  });

  it('starts a new line at each newline', () => {
    expect(wrapText('aa bb\ncc\n\ndd\n', 'body', 10, 100, measure)).toEqual(['aa bb', 'cc', '', 'dd']);
  });

  it('never breaks a line at a non-breaking space', () => {
    expect(wrapText('x aa bb', 'body', 10, 30, measure)).toEqual(['x', 'aa bb']);
  });

  it('ends a text cut to its last line with an ellipsis that fits', () => {
    expect(wrapClipped('aa bb cc', 'body', 10, 25, measure, 2)).toEqual(['aa bb', 'cc']);
    expect(wrapClipped('aa bb cc dd', 'body', 10, 25, measure, 1)).toEqual(['aa b…']);
    expect(wrapClipped('abc d ee', 'body', 10, 25, measure, 1)).toEqual(['abc…']);
  });
});

describe('tables', () => {
  const rows = [row([mark('filled'), text('Stealth'), text('+5')]), row([mark('empty'), text('Arcana'), text('+0')], 1)];
  const columns = [column(''), column('Skill'), column('Bonus', 'end')];

  it('gives mark columns a fixed width and the room to spare to the first text column', () => {
    const widths = columnWidths(columns, rows, context(200));
    expect(widths[0]).toBe(12);
    expect(widths[2]).toBe(20.25);
    expect(widths.reduce((sum, value) => sum + value, 0)).toBeCloseTo(200);
  });

  it('narrows the widest columns to an equal share when the table is too wide', () => {
    const wide = [row([text('x'.repeat(40)), text('y'.repeat(40)), text('z')])];
    const widths = columnWidths([column('A'), column('B'), column('C')], wide, context(100));
    expect(widths[2]).toBe(8);
    expect(widths[0]).toBeCloseTo(46);
    expect(widths[1]).toBeCloseTo(46);
  });

  it('draws a header row that is repeated when the table moves to a new column', () => {
    const pieces = blockPieces({ kind: 'table', columns, rows }, context(200));
    const [header, first] = pieces;
    expect(header?.keepWithNext).toBe(true);
    expect(textsOf(header?.ops ?? [])).toEqual(['Skill', 'Bonus']);
    expect(first?.header).toBe(header);
    expect(first?.ops.filter((op) => op.kind === 'circle')).toEqual([expect.objectContaining({ filled: true })]);
  });

  it('scales mark columns down to the width and never gives a column a negative width', () => {
    const marks = [row([mark('filled'), mark('empty'), text('Bob')])];
    expect(columnWidths([column(''), column(''), column('Name')], marks, context(20))).toEqual([10, 10, 0]);
  });

  it('wraps a header label onto a second line', () => {
    const [header] = blockPieces({ kind: 'table', columns: [column('Casting time')], rows: [row([text('1')])] }, context(40));
    expect(textsOf(header?.ops ?? [])).toEqual(['Casting', 'time']);
    expect(header?.height).toBeCloseTo(2 * 6.5 * 1.25 + 3);
  });

  it('ends a header label cut to two lines with an ellipsis', () => {
    const [header] = blockPieces({ kind: 'table', columns: [column('Casting abcdefghijk range')], rows: [row([text('1')])] }, context(40));
    expect(textsOf(header?.ops ?? [])).toEqual(['Casting', 'abcdefghij…']);
  });

  it('prints nothing for a table without rows', () => {
    expect(blockPieces({ kind: 'table', columns, rows: [] }, context(200))).toEqual([]);
  });

  it('splits a row taller than a column into lines that each repeat the header', () => {
    const pieces = blockPieces({ kind: 'table', columns: [column('Note')], rows: [row([text('word '.repeat(40))])] }, context(60, 50));
    const [header, ...lines] = pieces;
    expect(lines.length).toBeGreaterThan(4);
    expect(lines.every((found) => found.header === header && found.height <= 50)).toBe(true);
    expect(lines.map((found) => found.ops.filter((op) => op.kind === 'line').length)).toEqual([...lines.slice(1).map(() => 0), 1]);
  });

  it('splits a row that fits a column only without its repeated header', () => {
    const table = (lineCount: number) =>
      blockPieces({ kind: 'table', columns: [column('Note')], rows: [row([text(Array.from({ length: lineCount }, () => 'x').join('\n'))])] }, context(60, 50));
    const [header, ...lines] = table(4);
    expect(lines).toHaveLength(4);
    expect(lines.every((found) => (header?.height ?? 0) + found.height <= 50)).toBe(true);
    expect(table(3)).toHaveLength(2);
  });
});

describe('box rows', () => {
  it('wraps boxes, draws a tally for a pool or a large count, and nothing for an unlimited resource', () => {
    expect(boxForm({ count: 0, tally: false }, 100)).toEqual({ kind: 'none' });
    expect(boxForm({ count: 4, tally: false }, 100)).toEqual({ kind: 'boxes', perLine: 4, lines: 1 });
    expect(boxForm({ count: 12, tally: false }, 50)).toEqual({ kind: 'boxes', perLine: 5, lines: 3 });
    expect(boxForm({ count: 5, tally: true }, 100)).toEqual({ kind: 'tally' });
    expect(boxForm({ count: 30, tally: false }, 500)).toEqual({ kind: 'tally' });
  });

  it('draws a write-in field and the maximum for a tally', () => {
    const [found] = blockPieces({ kind: 'boxes', rows: [boxRow('Lay on Hands', 25, 'Long rest', true)] }, context(170));
    expect(textsOf(found?.ops ?? [])).toEqual(['Lay on Hands', '/ 25', 'Long rest']);
    expect(found?.ops.filter((op) => op.kind === 'rect')).toHaveLength(1);
  });

  const deathSaves: PrintBlock = {
    kind: 'boxGroups',
    groups: [
      { label: 'Successes', count: 3 },
      { label: 'Failures', count: 3 },
    ],
    separator: ' · ',
  };

  it('sets labelled groups of boxes on one line as a single piece', () => {
    const pieces = blockPieces(deathSaves, context(170));
    expect(pieces).toHaveLength(1);
    const ops = pieces[0]?.ops ?? [];
    expect(textsOf(ops)).toEqual(['Successes', ' · ', 'Failures']);
    const boxes = ops.filter((op) => op.kind === 'rect');
    expect(boxes).toHaveLength(6);
    expect(new Set(boxes.map((op) => op.y)).size).toBe(1);
    expect(Math.max(...boxes.map((op) => op.x + op.width))).toBeLessThanOrEqual(170);
  });

  it('starts a group that does not fit on the next line of the same piece', () => {
    const pieces = blockPieces(deathSaves, context(90));
    expect(pieces).toHaveLength(1);
    const ops = pieces[0]?.ops ?? [];
    expect(textsOf(ops)).toEqual(['Successes', 'Failures']);
    const boxes = ops.filter((op) => op.kind === 'rect');
    expect(boxes).toHaveLength(6);
    expect(new Set(boxes.map((op) => op.y)).size).toBe(2);
    expect(Math.max(...boxes.map((op) => op.x + op.width))).toBeLessThanOrEqual(90);
  });
});

describe('fields', () => {
  it('sets short fields side by side and long ones one per row', () => {
    const short = [
      { label: 'Name', value: 'Brom' },
      { label: 'Race', value: '' },
    ];
    expect(fieldColumns(short, context(400))).toBe(2);
    expect(fieldColumns([...short, { label: 'Languages', value: 'Common '.repeat(30) }], context(400))).toBe(1);
  });

  it('draws a blank line for an empty value', () => {
    const [found] = blockPieces({ kind: 'fields', fields: [{ label: 'Race', value: '' }] }, context(100));
    expect(textsOf(found?.ops ?? [])).toEqual(['Race']);
    expect(found?.ops.filter((op) => op.kind === 'line')).toHaveLength(1);
  });

  it('draws an empty box for a blank stat', () => {
    const [found] = blockPieces({ kind: 'stats', stats: [{ label: 'Current HP', value: '', note: null }] }, context(100));
    expect(textsOf(found?.ops ?? [])).toEqual(['Current HP']);
    expect(found?.ops[0]?.kind).toBe('rect');
  });

  it('keeps the rows of a short block together', () => {
    const stats = Array.from({ length: 5 }, (_, index) => ({ label: `S${String(index)}`, value: '', note: null }));
    expect(blockPieces({ kind: 'stats', stats }, context(100)).map((found) => found.keepWithNext)).toEqual([true, true, false]);
    const fields = Array.from({ length: 40 }, (_, index) => ({ label: `Field ${String(index)}`, value: 'x'.repeat(30) }));
    expect(blockPieces({ kind: 'fields', fields }, context(100, 400)).some((found) => found.keepWithNext)).toBe(false);
  });

  it('puts each line of a value with newlines on its own underline', () => {
    const [found] = blockPieces({ kind: 'fields', fields: [{ label: 'Allies', value: 'Hesk\nBryn' }] }, context(200));
    expect(textsOf(found?.ops ?? [])).toEqual(['Hesk', 'Bryn', 'Allies']);
    expect(found?.ops.filter((op) => op.kind === 'line')).toHaveLength(2);
  });

  it('splits a field taller than a column into lines, with the label under the last', () => {
    const pieces = blockPieces({ kind: 'fields', fields: [{ label: 'Backstory', value: 'word '.repeat(60) }] }, context(100, 60));
    expect(pieces.length).toBeGreaterThan(5);
    expect(pieces.map((found) => textsOf(found.ops).includes('Backstory'))).toEqual([...pieces.slice(1).map(() => false), true]);
    expect(pieces.every((found) => found.height <= 60)).toBe(true);
  });

  it('sets an entry as its label in bold as given with the text after it and wrapping under it, an indented one under it', () => {
    const pieces = blockPieces({ kind: 'entries', entries: [{ label: 'Rage:', text: '1 minute · Resistance to fire', indent: 0 }, { label: 'Bite', text: '', indent: 1 }] }, context(100));
    expect(pieces.map((found) => found.ops.map((op) => (op.kind === 'text' ? [op.x, op.text, op.font] : null)))).toEqual([
      [
        [0, 'Rage:', 'bold'],
        [25.5, '1 minute ·', 'body'],
      ],
      [[0, 'Resistance to fire', 'body']],
      [[8, 'Bite', 'bold']],
    ]);
    expect(pieces.map((found) => [found.gapBefore, found.keepWithNext])).toEqual([
      [0, true],
      [0, true],
      [1.5, false],
    ]);
  });
});

describe('sections', () => {
  it('keeps no piece of a section with the next section', () => {
    const pieces = sectionPieces(section('notes', 'Notes', [{ kind: 'list', title: 'Allies', items: [] }]), context(200));
    expect(pieces.map((found) => found.keepWithNext)).toEqual([true, false]);
  });

  it('ends a list title cut to one line with an ellipsis', () => {
    const [title] = blockPieces({ kind: 'list', title: 'Allies and enemies of the realm', items: [] }, context(100));
    expect(textsOf(title?.ops ?? [])).toEqual(['Allies and enemies of…']);
  });
});

describe('placing pieces', () => {
  const strip = (height: number, patch: Partial<Piece> = {}) => piece(height, [], patch);

  it('fills a column, moves on to the next one and then to a new sheet with the header again', () => {
    const header = strip(10, { keepWithNext: true });
    const rows = Array.from({ length: 5 }, () => strip(100, { header }));
    const placements = placeBand([header, ...rows], 2, 600, 60, 820);
    expect(placements.map(({ column, y, newSheet }) => [column, y, newSheet])).toEqual([
      [0, 600, false],
      [0, 610, false],
      [0, 710, false],
      [1, 600, false],
      [1, 610, false],
      [1, 710, false],
      [0, 60, true],
      [0, 70, false],
    ]);
  });

  it('keeps a heading with the piece after it', () => {
    const placements = placeBand([strip(700), strip(20, { keepWithNext: true }), strip(100)], 2, 60, 60, 820);
    expect(placements.map(({ column }) => column)).toEqual([0, 1, 1]);
  });

  it('moves a short boxes block to the next column as a whole', () => {
    const pieces = blockPieces({ kind: 'boxes', rows: [boxRow('2 d8', 2), boxRow('1 d10', 1)] }, context(170));
    expect(pieces.map((found) => found.keepWithNext)).toEqual([true, false]);
    const lead = strip(700);
    const bottom = 60 + lead.height + (pieces[0]?.height ?? 0) + 1;
    expect(placeBand([lead, ...pieces], 2, 60, 60, bottom).map(({ column }) => column)).toEqual([0, 1, 1]);
  });

  it('balances the columns of a band that fits on its sheet', () => {
    const pieces = Array.from({ length: 6 }, () => strip(50));
    const bottom = balancedBottom(pieces, 3, 100, 60);
    expect(bottom).toBeGreaterThanOrEqual(200);
    expect(bottom).toBeLessThan(250);
    expect(placeBand(pieces, 3, 100, 60, bottom).map(({ column }) => column)).toEqual([0, 0, 1, 1, 2, 2]);
  });

  it('moves the first piece of a band that starts too low to a new sheet', () => {
    const placements = placeBand([strip(40), strip(40)], 2, 800, 60, CONTENT_BOTTOM);
    expect(placements.map(({ column, y, newSheet }) => [column, y, newSheet])).toEqual([
      [0, 60, true],
      [0, 100, false],
    ]);
  });

  it('never balances a heading away from the piece it keeps with', () => {
    const pieces = [strip(20, { keepWithNext: true }), strip(10)];
    expect(placeBand(pieces, 2, 100, 60, balancedBottom(pieces, 2, 100, 60)).map(({ column }) => column)).toEqual([0, 0]);
  });

  it('breaks a chain only when it is taller than a whole column', () => {
    const placements = placeBand([strip(500, { keepWithNext: true }), strip(500)], 1, 60, 60, CONTENT_BOTTOM);
    expect(placements.map(({ y, newSheet }) => [y, newSheet])).toEqual([
      [60, false],
      [60, true],
    ]);
  });
});

describe('layoutDocument', () => {
  const longPage: PrintPage = {
    id: 'gear',
    title: 'Gear',
    sections: [
      section('items', 'Items', [
        { kind: 'table', columns: [column('Item')], rows: Array.from({ length: 80 }, (_, index) => row([text(`Item ${String(index)}`)])) },
      ]),
    ],
  };
  const document: PrintDocument = {
    title: 'Brom',
    pages: [longPage, { id: 'features', title: 'Notes', sections: [section('notes', 'Notes', [{ kind: 'text', blocks: [{ kind: 'list', items: ['One'] }] }])] }],
  };

  it('continues a long page on a new sheet with its title, and numbers every sheet', () => {
    const sheets = layoutDocument(document, measure, { style, notices: ['Attribution.'] });
    expect(sheets).toHaveLength(3);
    expect(sheets.map((ops) => textsOf(ops)[0])).toEqual(['Gear', 'Gear', 'Notes']);
    expect(sheets.map((ops) => textsOf(ops).slice(-2))).toEqual([
      ['Brom', '1 / 3'],
      ['Brom', '2 / 3'],
      ['Brom', '3 / 3'],
    ]);
    expect(textsOf(sheets[1] ?? [])).toContain('Item');
    expect(textsOf(sheets[2] ?? [])).toEqual(expect.arrayContaining(['•', 'One', 'Attribution.']));
  });

  it('keeps every piece above the footer however low a band starts', () => {
    for (let count = 40; count < 90; count++) {
      const gear: PrintDocument = {
        title: 'Brom',
        pages: [
          {
            id: 'gear',
            title: 'Gear',
            sections: [
              section('items', 'Items', [
                { kind: 'table', columns: [column('Item')], rows: Array.from({ length: count }, (_, index) => row([text(`Item ${String(index)}`)])) },
              ]),
              section('itemNotes', 'Item notes', [{ kind: 'text', blocks: [{ kind: 'paragraph', lead: 'Ring.', text: 'Note text. '.repeat(30) }] }]),
            ],
          },
        ],
      };
      const sheets = layoutDocument(gear, measure, { style, notices: ['Attribution.'] });
      const lowest = Math.max(...sheets.flatMap((ops) => ops.slice(0, -2).map((op) => (op.kind === 'line' ? op.y2 : op.y))));
      expect(lowest, `${String(count)} items`).toBeLessThanOrEqual(CONTENT_BOTTOM);
    }
  });
});
