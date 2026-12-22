import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FONT_SETS } from '@/looks/looks';
import { buildPrintDocument } from '../printDocument';
import { PRINT_PAGES } from '../sheetModel';
import { manual, manualInput, veylanInput } from '../testInputs';
import {
  codePointsOf,
  parseFace,
  parseFamilies,
  parseUnicodeRange,
  planRoles,
  PRINT_FONT_FILES,
  wishesOf,
  withPrintFiles,
  type CodeRange,
  type Face,
  type RolePlan,
} from './fontFaces';
import { BUILTIN_FONTS, isWoff2, renderSheetPdf, type RoleFont, type SheetFonts } from './pdfRender';

const NOTICE = 'This work includes material taken from the System Reference Document 5.1.';

// A TrueType font that ships inside the next package, so the test needs no font of its own.
const GEIST = new Uint8Array(
  readFileSync(join(dirname(createRequire(import.meta.url).resolve('next/package.json')), 'dist/compiled/@vercel/og/Geist-Regular.ttf')),
);

function latin1(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
}

// The strings drawn with the built-in fonts, which pdfkit writes as hex WinAnsi codes in TJ arrays.
function textsOf(pdf: Uint8Array): string[] {
  return [...latin1(pdf).matchAll(/\[([^\]]*)\]\s*TJ/g)].map(([, array = '']) =>
    [...array.matchAll(/<([0-9a-f]*)>/gi)]
      .map(([, hex = '']) => (hex.match(/../g) ?? []).map((pair) => String.fromCharCode(Number.parseInt(pair, 16))).join(''))
      .join(''),
  );
}

function pageCount(pdf: Uint8Array): number {
  return Number(/\/Type \/Pages\s*\/Count (\d+)/.exec(latin1(pdf))?.[1]);
}

// The glyphs of each string drawn with an embedded font, which pdfkit writes as four hex digits per glyph.
function glyphCounts(pdf: Uint8Array): number[] {
  return [...latin1(pdf).matchAll(/\[([^\]]*)\]\s*TJ/g)].map(([, array = '']) =>
    [...array.matchAll(/<([0-9a-f]*)>/gi)].reduce((sum, [, hex = '']) => sum + hex.length / 4, 0),
  );
}

function withBody(bytes: Uint8Array, instance: string | null = null, ranges: readonly CodeRange[] = [[0, 0x10ffff]]): SheetFonts {
  const body = { files: [{ bytes, ranges }], instance, synthetic: false, builtin: 'Helvetica' as const };
  return { ...BUILTIN_FONTS, roles: { ...BUILTIN_FONTS.roles, body } };
}

const CHUNKS = 'out/_next/static/chunks';

// The smallest variable Latin font of the last build, if there is one: next/font only ships WOFF2.
function builtVariableFont(): { bytes: Uint8Array; ranges: CodeRange[] } | null {
  const faces = existsSync(CHUNKS)
    ? readdirSync(CHUNKS)
        .filter((name) => name.endsWith('.css'))
        .flatMap((name) => [
          ...readFileSync(join(CHUNKS, name), 'utf8').matchAll(/@font-face\{[^}]*font-weight:\d+ \d+;[^}]*src:url\(\.\.\/media\/([^)]+\.woff2)\)[^}]*unicode-range:(U\+\?\?[^;}]*)/g),
        ])
        .map(([, file = '', range = '']) => ({ path: join(CHUNKS, '../media', file), range }))
        .filter(({ path }) => existsSync(path))
        .sort((a, b) => statSync(a.path).size - statSync(b.path).size)
    : [];
  const [smallest] = faces;
  return smallest === undefined ? null : { bytes: new Uint8Array(readFileSync(smallest.path)), ranges: parseUnicodeRange(smallest.range) };
}

const APP = 'https://app.test/';

function declarationsOf(block: string): Map<string, string> {
  return new Map(
    block.split(';').map((declaration): [string, string] => {
      const colon = declaration.indexOf(':');
      return [declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim()];
    }),
  );
}

interface BuiltLooks {
  faces: Face[];
  variables: Map<string, string>;
  fontSets: Map<string, Map<string, string>>;
}

// The @font-face rules, the next/font family variables and the font set tokens of the last build, if there is one.
function builtLooks(): BuiltLooks | null {
  const sheets = existsSync(CHUNKS)
    ? readdirSync(CHUNKS)
        .filter((name) => name.endsWith('.css'))
        .map((name) => ({ base: pathToFileURL(join(CHUNKS, name)).href, css: readFileSync(join(CHUNKS, name), 'utf8') }))
    : [];
  if (sheets.length === 0) {
    return null;
  }
  const faces = sheets.flatMap(({ base, css }) =>
    [...css.matchAll(/@font-face\{([^}]*)\}/g)].flatMap(([, block = '']) => {
      const rule = declarationsOf(block);
      const found = parseFace(
        {
          family: rule.get('font-family') ?? '',
          weight: rule.get('font-weight') ?? '',
          style: rule.get('font-style') ?? '',
          src: rule.get('src') ?? '',
          unicodeRange: rule.get('unicode-range') ?? '',
        },
        base,
      );
      return found === null ? [] : [found];
    }),
  );
  const css = sheets.map((sheet) => sheet.css).join('\n');
  const variables = new Map([...css.matchAll(/[{;](--font-[a-z-]+):([^;}]*)/g)].map(([, name = '', value = '']) => [name, value]));
  const fontSets = new Map([...css.matchAll(/:where\(\[data-fonts=(\w+)\]\)\{([^}]*)\}/g)].map(([, set = '', block = '']) => [set, declarationsOf(block)]));
  return { faces: withPrintFiles(faces, PRINT_FONT_FILES, APP), variables, fontSets };
}

// A print file resolves against the app, a build file against its stylesheet.
function bytesAt(url: string): Uint8Array {
  return new Uint8Array(readFileSync(url.startsWith(APP) ? join('public', new URL(url).pathname) : fileURLToPath(url)));
}

function roleFont({ faces, instance, synthetic, builtin }: RolePlan): RoleFont {
  return { files: faces.map((face) => ({ bytes: bytesAt(face.url), ranges: face.ranges })), instance, synthetic, builtin };
}

describe('renderSheetPdf', () => {
  it("renders Veylan's whole sheet as an A4 PDF with every page, the footers and the notices", async () => {
    const document = buildPrintDocument(veylanInput, { pages: PRINT_PAGES });
    const pdf = await renderSheetPdf(document, BUILTIN_FONTS, { notices: [NOTICE], compress: false });
    const source = latin1(pdf.bytes);
    expect(source.startsWith('%PDF-')).toBe(true);
    expect(source.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(source).toContain('/MediaBox [0 0 595.28 841.89]');
    expect(pdf.fontFallback).toBe(false);
    expect(pageCount(pdf.bytes)).toBe(9);
    const texts = textsOf(pdf.bytes);
    for (const expected of [
      'Character',
      'Gear',
      'Spells',
      'Features and notes',
      'Spell details',
      'Feature details',
      'Veylan Ostré',
      'Cleric (Tide) 4',
      'Stealth',
      'Gloam Cloak',
      'Brine Spark',
      'Ask for Bren at the east quay.',
      '1 / 9',
      '9 / 9',
      NOTICE,
    ]) {
      expect(texts).toContain(expected);
    }
  });

  it('renders a manual character on the pages it has', async () => {
    const document = buildPrintDocument(manualInput(manual()), { pages: PRINT_PAGES });
    const pdf = await renderSheetPdf(document, BUILTIN_FONTS, { notices: [], compress: false });
    expect(pageCount(pdf.bytes)).toBe(document.pages.length);
    expect(textsOf(pdf.bytes)).toEqual(expect.arrayContaining(['Brom', 'Hill dwarf', 'Second Wind', 'Shield']));
  });

  it('prints one empty page when no page is picked', async () => {
    const pdf = await renderSheetPdf({ title: 'Brom', pages: [] }, BUILTIN_FONTS, { notices: [], compress: false });
    expect(pageCount(pdf.bytes)).toBe(1);
    expect(textsOf(pdf.bytes)).toContain('1 / 1');
  });

  it('embeds and subsets a font file', async () => {
    const document = buildPrintDocument(manualInput(manual()), { pages: ['main'] });
    const pdf = await renderSheetPdf(document, withBody(GEIST), { notices: [], compress: false });
    expect(pdf.fontFallback).toBe(false);
    expect(latin1(pdf.bytes)).toContain('/FontFile2');
    expect(latin1(pdf.bytes)).toMatch(/\/BaseFont \/[A-Z]{6}\+Geist/);
  });

  it('falls back to the built-in font and says so when a font file is unusable', async () => {
    const document = buildPrintDocument(manualInput(manual()), { pages: ['main'] });
    const broken = await renderSheetPdf(document, withBody(new Uint8Array([1, 2, 3, 4])), { notices: [], compress: false });
    expect(broken.fontFallback).toBe(true);
    expect(textsOf(broken.bytes)).toContain('Brom');
    const woff2 = new Uint8Array([0x77, 0x4f, 0x46, 0x32, ...GEIST.slice(4)]);
    expect(isWoff2(woff2)).toBe(true);
    expect((await renderSheetPdf(document, withBody(woff2), { notices: [], compress: false })).fontFallback).toBe(true);
  });

  it('reports the loader fallback', async () => {
    const document = buildPrintDocument(manualInput(manual()), { pages: ['main'] });
    expect((await renderSheetPdf(document, { ...BUILTIN_FONTS, fallback: true }, { notices: [], compress: true })).fontFallback).toBe(true);
  });

  it('draws every letter as its own glyph, without ligatures', async () => {
    const pdf = await renderSheetPdf({ title: 'office', pages: [] }, withBody(GEIST), { notices: ['office'], compress: false });
    expect(glyphCounts(pdf.bytes).sort()).toEqual([5, 6, 6]);
  });

  it('prints characters no font holds as "?" and says so', async () => {
    const plain = await renderSheetPdf({ title: 'Veylan Ostré – “Œuvre”', pages: [] }, BUILTIN_FONTS, { notices: [], compress: false });
    expect(plain.replacedCharacters).toBe(false);
    expect(textsOf(plain.bytes).find((text) => text.startsWith('Veylan Ostré'))).not.toContain('?');
    const pdf = await renderSheetPdf({ title: 'Łukasz → Жаров', pages: [] }, BUILTIN_FONTS, { notices: [], compress: false });
    expect(pdf.replacedCharacters).toBe(true);
    expect(textsOf(pdf.bytes)).toContain('?ukasz ? ?????');
  });

  it('draws the characters a font file lacks in the built-in font', async () => {
    const pdf = await renderSheetPdf({ title: 'Dvořák', pages: [] }, withBody(GEIST, null, [[0, 0xff]]), { notices: [], compress: false });
    expect(pdf.fontFallback).toBe(false);
    expect(pdf.replacedCharacters).toBe(true);
    expect(textsOf(pdf.bytes)).toContain('?');
    expect(glyphCounts(pdf.bytes)).toEqual(expect.arrayContaining([3, 2]));
  });

  it('draws the characters missing from a font inside its ranges in the built-in font', async () => {
    const atkinson = bytesAt(new URL('/fonts/atkinson-hyperlegible/AtkinsonHyperlegible-Regular.ttf', APP).href);
    const hyphen = await renderSheetPdf({ title: 'Brom‑Hal', pages: [] }, withBody(atkinson), { notices: [], compress: false });
    expect(hyphen.replacedCharacters).toBe(false);
    expect(textsOf(hyphen.bytes)).toContain('-');
    expect(glyphCounts(hyphen.bytes)).toEqual(expect.arrayContaining([4, 3]));
    const fell = bytesAt(new URL('/fonts/im-fell-english/IMFeENrm28P.ttf', APP).href);
    const minus = await renderSheetPdf({ title: '−2 AC', pages: [] }, withBody(fell), { notices: [], compress: false });
    expect(minus.replacedCharacters).toBe(true);
    expect(textsOf(minus.bytes)).toContain('?');
  });

  const variable = builtVariableFont();

  it.skipIf(variable === null)('embeds a variable WOFF2 font from the build', async () => {
    if (variable === null) {
      return;
    }
    const document = buildPrintDocument(manualInput(manual()), { pages: ['main'] });
    const pdf = await renderSheetPdf(document, withBody(variable.bytes, 'Regular', variable.ranges), { notices: [], compress: false });
    expect(pdf.fontFallback).toBe(false);
    expect(latin1(pdf.bytes)).toContain('/FontFile2');
  });

  it.each(PRINT_FONT_FILES)('embeds the print file $path', async ({ path }) => {
    const bytes = bytesAt(new URL(path, APP).href);
    expect(isWoff2(bytes)).toBe(false);
    const document = buildPrintDocument(manualInput(manual()), { pages: ['main'] });
    const pdf = await renderSheetPdf(document, withBody(bytes), { notices: [], compress: false });
    expect(pdf.fontFallback).toBe(false);
    expect(latin1(pdf.bytes)).toContain('/FontFile2');
    expect(existsSync(join('public', dirname(path), 'OFL.txt'))).toBe(true);
  });

  const looks = builtLooks();

  it.skipIf(looks === null).each(FONT_SETS.filter((set) => set !== 'native'))('embeds every font of the %s font set from the build', async (set) => {
    if (looks === null) {
      return;
    }
    const tokens = looks.fontSets.get(set);
    const token = (name: string) => (tokens?.get(name) ?? '').replace(/var\((--[\w-]+)\)/g, (_, variable: string) => looks.variables.get(variable) ?? '');
    const document = buildPrintDocument(veylanInput, { pages: ['main'] });
    const plans = planRoles(
      looks.faces,
      wishesOf(parseFamilies(token('--font-body')), parseFamilies(token('--font-heading')), Number(token('--font-heading-weight'))),
      codePointsOf(document),
    );
    for (const plan of [plans.body, plans.bold, plans.heading]) {
      expect(plan.faces.length).toBeGreaterThan(0);
    }
    const fonts: SheetFonts = { roles: { body: roleFont(plans.body), bold: roleFont(plans.bold), heading: roleFont(plans.heading) }, headingScale: 1, fallback: false };
    const pdf = await renderSheetPdf(document, fonts, { notices: [], compress: false });
    expect(pdf.fontFallback).toBe(false);
    expect(pdf.replacedCharacters).toBe(false);
  });
});
