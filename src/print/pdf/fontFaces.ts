export const FONT_ROLES = ['body', 'bold', 'heading'] as const;

export type FontRole = (typeof FONT_ROLES)[number];

export type BuiltinFont = 'Helvetica' | 'Helvetica-Bold' | 'Times-Roman' | 'Times-Bold';

export type CodeRange = readonly [number, number];

export const ALL_CODE_POINTS: CodeRange = [0, 0x10ffff];
const BOLD_WEIGHT = 700;
const SYNTHETIC_FROM = 600;

// The descriptors of one @font-face rule as the CSSOM gives them.
export interface FaceRule {
  family: string;
  weight: string;
  style: string;
  src: string;
  unicodeRange: string;
}

export interface Face {
  family: string;
  weights: readonly [number, number];
  url: string;
  ranges: readonly CodeRange[];
}

// The font files one role needs: the subsets of one family and weight, and the instance of a variable font.
export interface RolePlan {
  faces: readonly Face[];
  instance: string | null;
  synthetic: boolean;
  builtin: BuiltinFont;
}

export interface FontWish {
  families: readonly string[];
  weight: number;
}

function unquote(value: string): string {
  const trimmed = value.trim();
  return /^(['"]).*\1$/.test(trimmed) ? trimmed.slice(1, -1) : trimmed;
}

export function parseFamilies(list: string): string[] {
  return list
    .split(',')
    .map(unquote)
    .filter((family) => family !== '');
}

export function parseWeight(value: string): readonly [number, number] | null {
  const named: Readonly<Record<string, number>> = { normal: 400, bold: BOLD_WEIGHT };
  const parts = value
    .trim()
    .split(/\s+/)
    .map((part) => named[part] ?? Number(part));
  const [min, max = min] = parts;
  if (min === undefined || max === undefined || !Number.isFinite(min) || !Number.isFinite(max) || parts.length > 2) {
    return null;
  }
  return [min, max];
}

function hex(value: string): number {
  return Number.parseInt(value, 16);
}

export function parseUnicodeRange(value: string): CodeRange[] {
  const ranges = value
    .split(',')
    .map((part) => part.trim().replace(/^u\+/i, ''))
    .filter((part) => part !== '')
    .flatMap((part): CodeRange[] => {
      if (part.includes('?')) {
        return [[hex(part.replaceAll('?', '0')), hex(part.replaceAll('?', 'F'))]];
      }
      const [start = '', end = start] = part.split('-');
      const range: CodeRange = [hex(start), hex(end)];
      return Number.isNaN(range[0]) || Number.isNaN(range[1]) ? [] : [range];
    });
  return ranges.length === 0 ? [ALL_CODE_POINTS] : ranges;
}

const EMBEDDABLE_FORMATS = new Set(['woff2', 'woff', 'truetype', 'opentype']);

export function parseSrcUrl(src: string): string | null {
  for (const match of src.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)\s*(?:format\(\s*['"]?([\w-]+)['"]?\s*\))?/g)) {
    const [, , url = '', format] = match;
    if (url !== '' && (format === undefined || EMBEDDABLE_FORMATS.has(format))) {
      return url;
    }
  }
  return null;
}

function resolvedUrl(url: string, base: string): string | null {
  try {
    return new URL(url, base).href;
  } catch {
    return null;
  }
}

export function parseFace(rule: FaceRule, base: string): Face | null {
  const weights = parseWeight(rule.weight === '' ? 'normal' : rule.weight);
  const src = parseSrcUrl(rule.src);
  const url = src === null ? null : resolvedUrl(src, base);
  if (weights === null || url === null || (rule.style !== '' && rule.style !== 'normal')) {
    return null;
  }
  return { family: unquote(rule.family), weights, url, ranges: parseUnicodeRange(rule.unicodeRange) };
}

export interface PrintFontFile {
  family: string;
  weight: number;
  path: string;
}

// next/font ships these static families only as WOFF2, which fontkit can't subset, so the PDF uses TTF copies.
export const PRINT_FONT_FILES: readonly PrintFontFile[] = [
  { family: 'Uncial Antiqua', weight: 400, path: '/fonts/uncial-antiqua/UncialAntiqua-Regular.ttf' },
  { family: 'Alegreya Sans', weight: 400, path: '/fonts/alegreya-sans/AlegreyaSans-Regular.ttf' },
  { family: 'Alegreya Sans', weight: 700, path: '/fonts/alegreya-sans/AlegreyaSans-Bold.ttf' },
  { family: 'Atkinson Hyperlegible', weight: 400, path: '/fonts/atkinson-hyperlegible/AtkinsonHyperlegible-Regular.ttf' },
  { family: 'Atkinson Hyperlegible', weight: 700, path: '/fonts/atkinson-hyperlegible/AtkinsonHyperlegible-Bold.ttf' },
  { family: 'IM Fell English', weight: 400, path: '/fonts/im-fell-english/IMFeENrm28P.ttf' },
];

// The subsets of a family and weight with a print file become one face of that file, covering what they covered.
export function withPrintFiles(faces: readonly Face[], files: readonly PrintFontFile[], base: string): Face[] {
  const fileOf = (face: Face) => files.find((file) => file.family === face.family && face.weights.every((weight) => weight === file.weight));
  const covered = new Map<PrintFontFile, CodeRange[]>();
  for (const face of faces) {
    const file = fileOf(face);
    if (file !== undefined) {
      covered.set(file, [...(covered.get(file) ?? []), ...face.ranges]);
    }
  }
  return faces.flatMap((face): Face[] => {
    const file = fileOf(face);
    if (file === undefined) {
      return [face];
    }
    const ranges = covered.get(file);
    covered.delete(file);
    return ranges === undefined ? [] : [{ family: face.family, weights: face.weights, url: new URL(file.path, base).href, ranges }];
  });
}

function distance([min, max]: readonly [number, number], weight: number): number {
  return weight < min ? min - weight : Math.max(0, weight - max);
}

export function facesFor(faces: readonly Face[], family: string, weight: number): Face[] {
  const ofFamily = faces.filter((face) => face.family === family);
  const best = Math.min(...ofFamily.map((face) => distance(face.weights, weight)));
  const closest = ofFamily.filter((face) => distance(face.weights, weight) === best);
  const weights = closest[0]?.weights;
  return weights === undefined ? [] : closest.filter((face) => face.weights[0] === weights[0] && face.weights[1] === weights[1]);
}

export function covers(ranges: readonly CodeRange[], codePoint: number): boolean {
  return ranges.some(([start, end]) => codePoint >= start && codePoint <= end);
}

export function rangesOf(codePoints: Iterable<number>): CodeRange[] {
  const ranges: [number, number][] = [];
  for (const codePoint of [...new Set(codePoints)].sort((a, b) => a - b)) {
    const last = ranges.at(-1);
    if (last !== undefined && codePoint === last[1] + 1) {
      last[1] = codePoint;
    } else {
      ranges.push([codePoint, codePoint]);
    }
  }
  return ranges;
}

export function intersectRanges(first: readonly CodeRange[], second: readonly CodeRange[]): CodeRange[] {
  return first.flatMap(([start, end]) =>
    second.flatMap(([from, to]): CodeRange[] => {
      const low = Math.max(start, from);
      const high = Math.min(end, to);
      return low <= high ? [[low, high]] : [];
    }),
  );
}

export function facesNeeded(faces: readonly Face[], codePoints: Iterable<number>): Face[] {
  const needed = new Set<Face>();
  for (const codePoint of codePoints) {
    const face = faces.find((candidate) => covers(candidate.ranges, codePoint));
    if (face !== undefined) {
      needed.add(face);
    }
  }
  const first = faces[0];
  if (needed.size === 0 && first !== undefined) {
    needed.add(first);
  }
  return faces.filter((face) => needed.has(face));
}

export interface SubsetRun {
  subset: number;
  text: string;
}

// Each character is drawn from a subset that holds it, staying in the current one where it can; -1 when none does.
export function subsetRuns(subsets: readonly (readonly CodeRange[])[], text: string): SubsetRun[] {
  const runs: SubsetRun[] = [];
  for (const character of text) {
    const codePoint = character.codePointAt(0) ?? 0;
    const last = runs.at(-1);
    const current = last === undefined ? undefined : subsets[last.subset];
    const subset =
      last !== undefined && current !== undefined && covers(current, codePoint) ? last.subset : subsets.findIndex((ranges) => covers(ranges, codePoint));
    if (last?.subset === subset) {
      last.text += character;
    } else {
      runs.push({ subset, text: character });
    }
  }
  return runs;
}

// pdfkit 0.21 WIN_ANSI_MAP: the characters outside Latin-1 that its built-in fonts can encode.
const WIN_ANSI_EXTRAS = new Set([
  0x152, 0x153, 0x160, 0x161, 0x178, 0x17d, 0x17e, 0x192, 0x2c6, 0x2dc, 0x2010, 0x2011, 0x2013, 0x2014, 0x2018, 0x2019, 0x201a, 0x201c, 0x201d,
  0x201e, 0x2020, 0x2021, 0x2022, 0x2026, 0x202f, 0x2030, 0x2039, 0x203a, 0x20ac, 0x2122,
]);

function isWinAnsi(codePoint: number): boolean {
  return (codePoint >= 0x20 && codePoint <= 0x7e) || (codePoint >= 0xa0 && codePoint <= 0xff) || WIN_ANSI_EXTRAS.has(codePoint);
}

// The built-in PDF fonts encode text as WinAnsi, where any other character prints as a wrong one.
export function toWinAnsi(text: string): string {
  let result = '';
  for (const character of text) {
    result += isWinAnsi(character.codePointAt(0) ?? 0) ? character : '?';
  }
  return result;
}

const INSTANCE_NAMES: readonly (readonly [number, string])[] = [
  [100, 'Thin'],
  [200, 'ExtraLight'],
  [300, 'Light'],
  [400, 'Regular'],
  [500, 'Medium'],
  [600, 'SemiBold'],
  [700, 'Bold'],
  [800, 'ExtraBold'],
  [900, 'Black'],
];

export function instanceName(weight: number): string {
  const [, name] = INSTANCE_NAMES.reduce((best, candidate) =>
    Math.abs(candidate[0] - weight) < Math.abs(best[0] - weight) ? candidate : best,
  );
  return name;
}

export function builtinFor(families: readonly string[], weight: number): BuiltinFont {
  const serif = families.includes('serif');
  if (weight >= SYNTHETIC_FROM) {
    return serif ? 'Times-Bold' : 'Helvetica-Bold';
  }
  return serif ? 'Times-Roman' : 'Helvetica';
}

function clamp(weight: number, [min, max]: readonly [number, number]): number {
  return Math.min(max, Math.max(min, weight));
}

// pdfkit merges two instances of one variable font file (same PostScript name), so a file is used at one weight
// only: the first role that needs it decides, later roles at a heavier weight get a synthetic bold.
export function planRoles(faces: readonly Face[], wishes: Readonly<Record<FontRole, FontWish>>, codePoints: Iterable<number>): Record<FontRole, RolePlan> {
  const all = [...codePoints];
  const instances = new Map<string, number>();
  const plan = (role: FontRole): RolePlan => {
    const { families, weight } = wishes[role];
    const builtin = builtinFor(families, weight);
    const family = families[0];
    const matching = family === undefined ? [] : facesNeeded(facesFor(faces, family, weight), all);
    const first = matching[0];
    if (first === undefined) {
      return { faces: [], instance: null, synthetic: false, builtin };
    }
    const variable = first.weights[0] !== first.weights[1];
    const used = instances.get(first.url) ?? (variable ? clamp(weight, first.weights) : first.weights[0]);
    for (const face of matching) {
      instances.set(face.url, used);
    }
    return {
      faces: matching,
      instance: variable ? instanceName(used) : null,
      synthetic: weight >= SYNTHETIC_FROM && used < SYNTHETIC_FROM,
      builtin,
    };
  };
  return { body: plan('body'), bold: plan('bold'), heading: plan('heading') };
}

export function wishesOf(bodyFamilies: readonly string[], headingFamilies: readonly string[], headingWeight: number): Record<FontRole, FontWish> {
  return {
    body: { families: bodyFamilies, weight: 400 },
    bold: { families: bodyFamilies, weight: BOLD_WEIGHT },
    heading: { families: headingFamilies, weight: headingWeight },
  };
}

export function codePointsOf(value: unknown, into = new Set<number>()): Set<number> {
  if (typeof value === 'string') {
    for (const character of value) {
      into.add(character.codePointAt(0) ?? 0);
    }
  } else if (Array.isArray(value)) {
    for (const item of value) {
      codePointsOf(item, into);
    }
  } else if (typeof value === 'object' && value !== null) {
    for (const item of Object.values(value)) {
      codePointsOf(item, into);
    }
  }
  return into;
}
