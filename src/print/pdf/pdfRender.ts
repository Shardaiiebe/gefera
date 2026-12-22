import type { PDFDocument, TextFeatures } from 'pdfkit';
import type { PrintDocument } from '../sheetModel';
import { BULLET } from './blocks';
import type { Measure, Op } from './drawing';
import {
  ALL_CODE_POINTS,
  codePointsOf,
  covers,
  intersectRanges,
  rangesOf,
  subsetRuns,
  toWinAnsi,
  type BuiltinFont,
  type CodeRange,
  type FontRole,
} from './fontFaces';
import { A4, layoutDocument } from './pageFlow';
import { ELLIPSIS } from './wrap';

export interface FontFile {
  bytes: Uint8Array;
  ranges: readonly CodeRange[];
}

// The unicode-range subsets of one font at one weight; `instance` names the weight of a variable font, `synthetic`
// thickens a regular font into bold. Without files the built-in font is used.
export interface RoleFont {
  files: readonly FontFile[];
  instance: string | null;
  synthetic: boolean;
  builtin: BuiltinFont;
}

export interface SheetFonts {
  roles: Readonly<Record<FontRole, RoleFont>>;
  headingScale: number;
  fallback: boolean;
}

// `replacedCharacters` is set when characters no font of the sheet holds were printed as "?".
export interface SheetPdf {
  bytes: Uint8Array;
  fontFallback: boolean;
  replacedCharacters: boolean;
}

export interface RenderOptions {
  notices: readonly string[];
  compress: boolean;
}

function builtinRole(builtin: BuiltinFont): RoleFont {
  return { files: [], instance: null, synthetic: false, builtin };
}

export const BUILTIN_FONTS: SheetFonts = {
  roles: { body: builtinRole('Helvetica'), bold: builtinRole('Helvetica-Bold'), heading: builtinRole('Helvetica-Bold') },
  headingScale: 1,
  fallback: false,
};

interface OpenRole {
  names: readonly string[];
  ranges: readonly (readonly CodeRange[])[];
  synthetic: boolean;
  builtin: BuiltinFont;
}

const SYNTHETIC_STROKE = 0.035;

// Ligatures would turn "fi" into one glyph that copies out of the PDF as something else.
const FEATURES: TextFeatures = { liga: false, clig: false };

const LAYOUT_CHARACTERS = `0123456789 /${BULLET}${ELLIPSIS}`;

type Pdfkit = typeof import('pdfkit');

function newDocument({ PDFDocument }: Pdfkit, title: string, compress: boolean): PDFDocument {
  return new PDFDocument({ size: [A4.width, A4.height], margin: 0, autoFirstPage: false, compress, font: null, info: { Title: title } });
}

const WOFF2_SIGNATURE = [0x77, 0x4f, 0x46, 0x32];

export function isWoff2(bytes: Uint8Array): boolean {
  return WOFF2_SIGNATURE.every((byte, index) => bytes[index] === byte);
}

function sampleText(file: FontFile, codePoints: readonly number[]): string {
  return codePoints
    .filter((codePoint) => codePoint >= 0x20 && covers(file.ranges, codePoint))
    .map((codePoint) => String.fromCodePoint(codePoint))
    .join('');
}

// pdfkit has no public accessor for the fontkit font of the current font; without it every character counts as held.
function heldRanges(document: PDFDocument): readonly CodeRange[] {
  const current: unknown = Reflect.get(document, '_font');
  const font: unknown = typeof current === 'object' && current !== null ? Reflect.get(current, 'font') : undefined;
  const characters: unknown = typeof font === 'object' && font !== null ? Reflect.get(font, 'characterSet') : undefined;
  if (!Array.isArray(characters)) {
    return [ALL_CODE_POINTS];
  }
  const values: unknown[] = characters;
  return rangesOf(values.filter((value) => typeof value === 'number'));
}

// The ranges of a file narrowed to the characters it holds, or null when it can't be embedded.
type Trial = (file: FontFile, instance: string | null) => readonly CodeRange[] | null;

// fontkit 3.0 subsets a WOFF2 font from its glyf table, which WOFF2 stores transformed: a static WOFF2 font embeds
// blank or broken glyphs. A variable one works, since its instance's outlines are encoded again. pdfkit subsets only
// when the document ends, so a trial document with the sheet's characters finds any other failure before the real
// one depends on the font. Roles that share a file share its result.
function trialOf(pdfkit: Pdfkit, codePoints: readonly number[]): Trial {
  const results = new Map<Uint8Array, readonly CodeRange[] | null>();
  const embeds = (file: FontFile, instance: string | null): readonly CodeRange[] | null => {
    if (instance === null && isWoff2(file.bytes)) {
      return null;
    }
    const text = sampleText(file, codePoints);
    const trial = newDocument(pdfkit, '', false);
    try {
      trial.registerFont('trial', file.bytes, instance ?? undefined);
      trial.addPage().font('trial');
      const held = heldRanges(trial);
      if (text !== '') {
        trial.text(text, 0, 0, { lineBreak: false, baseline: 'alphabetic', fill: true, stroke: false, features: FEATURES });
      }
      trial.end();
      return held;
    } catch {
      return null;
    }
  };
  return (file, instance) => {
    const known = results.has(file.bytes) ? (results.get(file.bytes) ?? null) : embeds(file, instance);
    results.set(file.bytes, known);
    return known === null ? null : intersectRanges(file.ranges, known);
  };
}

function openRole(document: PDFDocument, role: FontRole, font: RoleFont, trial: Trial): OpenRole | null {
  const ranges: (readonly CodeRange[])[] = [];
  for (const file of font.files) {
    const held = trial(file, font.instance);
    if (held === null) {
      return null;
    }
    ranges.push(held);
  }
  const names = font.files.map((file, index) => {
    const name = `${role}-${String(index)}`;
    document.registerFont(name, file.bytes, font.instance ?? undefined);
    return name;
  });
  return { names, ranges, synthetic: font.synthetic, builtin: font.builtin };
}

function openFonts(document: PDFDocument, fonts: SheetFonts, trial: Trial): { roles: Record<FontRole, OpenRole>; failed: boolean } {
  let failed = false;
  const open = (role: FontRole): OpenRole => {
    const font = fonts.roles[role];
    const opened = openRole(document, role, font, trial);
    if (opened === null) {
      failed = true;
      return { names: [], ranges: [], synthetic: false, builtin: font.builtin };
    }
    return opened;
  };
  const roles = { body: open('body'), bold: open('bold'), heading: open('heading') };
  return { roles, failed };
}

interface Segment {
  font: string;
  text: string;
  synthetic: boolean;
  replaced: boolean;
}

function segmentsOf(role: OpenRole, text: string): Segment[] {
  return subsetRuns(role.ranges, text).map(({ subset, text: run }) => {
    const name = role.names[subset];
    if (name !== undefined) {
      return { font: name, text: run, synthetic: role.synthetic, replaced: false };
    }
    const encoded = toWinAnsi(run);
    return { font: role.builtin, text: encoded, synthetic: false, replaced: encoded !== run };
  });
}

type SegmentWidth = (segment: Segment, size: number) => number;

// pdfkit skips its own layout cache when features are given.
function segmentWidthOf(document: PDFDocument): SegmentWidth {
  const unitWidths = new Map<string, number>();
  return ({ font, text }, size) => {
    const key = `${font}\u0000${text}`;
    const known = unitWidths.get(key) ?? document.font(font).fontSize(1).widthOfString(text, { features: FEATURES });
    unitWidths.set(key, known);
    return known * size;
  };
}

function measureWith(roles: Readonly<Record<FontRole, OpenRole>>, segmentWidth: SegmentWidth): Measure {
  return {
    width: (text, font, size) => segmentsOf(roles[font], text).reduce((sum, segment) => sum + segmentWidth(segment, size), 0),
  };
}

function drawText(document: PDFDocument, op: Extract<Op, { kind: 'text' }>, role: OpenRole, segmentWidth: SegmentWidth): boolean {
  let x = op.x;
  let replaced = false;
  for (const segment of segmentsOf(role, op.text)) {
    document.font(segment.font).fontSize(op.size);
    if (segment.synthetic) {
      document.lineWidth(op.size * SYNTHETIC_STROKE);
    }
    document.text(segment.text, x, op.y, { lineBreak: false, baseline: 'alphabetic', fill: true, stroke: segment.synthetic, features: FEATURES });
    x += segmentWidth(segment, op.size);
    replaced ||= segment.replaced;
  }
  return replaced;
}

function draw(document: PDFDocument, ops: readonly Op[], roles: Readonly<Record<FontRole, OpenRole>>, segmentWidth: SegmentWidth): boolean {
  let replaced = false;
  for (const op of ops) {
    switch (op.kind) {
      case 'text':
        replaced = drawText(document, op, roles[op.font], segmentWidth) || replaced;
        break;
      case 'line':
        document.lineWidth(op.width).moveTo(op.x1, op.y1).lineTo(op.x2, op.y2).stroke();
        break;
      case 'rect':
        document.lineWidth(op.line);
        if (op.radius > 0) {
          document.roundedRect(op.x, op.y, op.width, op.height, op.radius).stroke();
        } else {
          document.rect(op.x, op.y, op.width, op.height).stroke();
        }
        break;
      case 'circle':
        if (op.filled) {
          document.circle(op.x, op.y, op.radius).fill();
        } else {
          document.lineWidth(op.line).circle(op.x, op.y, op.radius).stroke();
        }
        break;
    }
  }
  return replaced;
}

function collect(document: PDFDocument): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    document.on('data', (chunk) => chunks.push(chunk));
    document.on('error', reject);
    document.on('end', () => {
      const bytes = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0));
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      resolve(bytes);
    });
  });
}

async function registerBuiltins(): Promise<Pdfkit> {
  const [pdfkit, ...builtins] = await Promise.all([
    import('pdfkit'),
    import('pdfkit/standard-fonts/Helvetica'),
    import('pdfkit/standard-fonts/HelveticaBold'),
    import('pdfkit/standard-fonts/TimesRoman'),
    import('pdfkit/standard-fonts/TimesBold'),
  ]);
  pdfkit.registerStdFonts(...builtins.map((module) => module.default));
  return pdfkit;
}

// pdfkit is loaded here, when a sheet is made, so it never runs during the static prerender.
export async function renderSheetPdf(document: PrintDocument, fonts: SheetFonts, { notices, compress }: RenderOptions): Promise<SheetPdf> {
  const pdfkit = await registerBuiltins();
  const pdf = newDocument(pdfkit, document.title, compress);
  const output = collect(pdf);
  const { roles, failed } = openFonts(pdf, fonts, trialOf(pdfkit, [...codePointsOf([document, notices, LAYOUT_CHARACTERS])]));
  const segmentWidth = segmentWidthOf(pdf);
  const pages = layoutDocument(document, measureWith(roles, segmentWidth), { style: { headingScale: fonts.headingScale }, notices });
  let replacedCharacters = false;
  for (const ops of pages) {
    pdf.addPage();
    pdf.fillColor('black').strokeColor('black');
    replacedCharacters = draw(pdf, ops, roles, segmentWidth) || replacedCharacters;
  }
  pdf.end();
  return { bytes: await output, fontFallback: fonts.fallback || failed, replacedCharacters };
}
