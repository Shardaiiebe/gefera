import { describe, expect, it } from 'vitest';
import {
  builtinFor,
  codePointsOf,
  facesFor,
  facesNeeded,
  intersectRanges,
  instanceName,
  parseFace,
  parseFamilies,
  parseSrcUrl,
  parseUnicodeRange,
  parseWeight,
  planRoles,
  PRINT_FONT_FILES,
  rangesOf,
  subsetRuns,
  toWinAnsi,
  wishesOf,
  withPrintFiles,
  type Face,
} from './fontFaces';

const LATIN = 'U+0000-00FF, U+0131, U+2000-206F';
const LATIN_EXT = 'U+0100-02BA, U+1E00-1E9F';

function face(family: string, weight: string, file: string, unicodeRange = LATIN): Face {
  const found = parseFace({ family, weight, style: 'normal', src: `url(../media/${file}) format("woff2")`, unicodeRange }, 'https://app.test/_next/static/chunks/a.css');
  if (found === null) {
    throw new Error('Face not parsed.');
  }
  return found;
}

const FACES: Face[] = [
  face('"Alegreya Sans"', '400', 'sans-ext.woff2', LATIN_EXT),
  face('"Alegreya Sans"', '400', 'sans.woff2'),
  face('"Alegreya Sans"', '700', 'sans-bold.woff2'),
  face('Alegreya', '400 900', 'alegreya.woff2'),
  face('Uncial Antiqua', '400', 'uncial.woff2'),
];

describe('parsing @font-face rules', () => {
  it('reads family lists, weights, ranges and the first embeddable source', () => {
    expect(parseFamilies('"Alegreya Sans", "Alegreya Sans Fallback", system-ui, sans-serif')).toEqual([
      'Alegreya Sans',
      'Alegreya Sans Fallback',
      'system-ui',
      'sans-serif',
    ]);
    expect(parseWeight('400 900')).toEqual([400, 900]);
    expect(parseWeight('bold')).toEqual([700, 700]);
    expect(parseWeight('heavy')).toBeNull();
    expect(parseUnicodeRange('U+??, U+131, U+152-153')).toEqual([
      [0, 0xff],
      [0x131, 0x131],
      [0x152, 0x153],
    ]);
    expect(parseUnicodeRange('')).toEqual([[0, 0x10ffff]]);
    expect(parseSrcUrl('local(Arial)')).toBeNull();
    expect(parseSrcUrl('url("a.eot") format("embedded-opentype"), url(\'b.woff2\') format("woff2")')).toBe('b.woff2');
  });

  it('resolves the source against the stylesheet and skips italic and source-less faces', () => {
    expect(face('Alegreya', '400 900', 'x.woff2').url).toBe('https://app.test/_next/static/media/x.woff2');
    const rule = { family: 'X', weight: '400', style: 'normal', src: 'url(x.woff2)', unicodeRange: '' };
    expect(parseFace({ ...rule, style: 'italic' }, 'https://app.test/')).toBeNull();
    expect(parseFace({ ...rule, src: 'local(Arial)' }, 'https://app.test/')).toBeNull();
    expect(parseFace({ ...rule, src: 'url(http://[bad)' }, 'https://app.test/')).toBeNull();
  });

  it('parses faces where URL.canParse is missing, as in Safari before 17', () => {
    const canParse = Object.getOwnPropertyDescriptor(URL, 'canParse');
    Reflect.deleteProperty(URL, 'canParse');
    try {
      const rule = { family: 'X', weight: '400', style: 'normal', src: 'url(x.woff2)', unicodeRange: '' };
      expect(parseFace(rule, 'https://app.test/css/')?.url).toBe('https://app.test/css/x.woff2');
      expect(parseFace({ ...rule, src: 'url(http://[bad)' }, 'https://app.test/')).toBeNull();
    } finally {
      if (canParse !== undefined) {
        Object.defineProperty(URL, 'canParse', canParse);
      }
    }
  });
});

describe('choosing font files', () => {
  it('takes every subset of the closest weight of the family', () => {
    expect(facesFor(FACES, 'Alegreya Sans', 400).map((found) => found.url)).toEqual([
      'https://app.test/_next/static/media/sans-ext.woff2',
      'https://app.test/_next/static/media/sans.woff2',
    ]);
    expect(facesFor(FACES, 'Alegreya Sans', 800).map((found) => found.url)).toEqual(['https://app.test/_next/static/media/sans-bold.woff2']);
    expect(facesFor(FACES, 'Alegreya', 700)).toHaveLength(1);
    expect(facesFor(FACES, 'system-ui', 400)).toEqual([]);
  });

  it('turns code points into ranges and narrows ranges to the ones a font holds', () => {
    expect(rangesOf([0x43, 0x41, 0x42, 0x45, 0x42, 0x2011])).toEqual([
      [0x41, 0x43],
      [0x45, 0x45],
      [0x2011, 0x2011],
    ]);
    expect(rangesOf([])).toEqual([]);
    expect(intersectRanges(parseUnicodeRange(LATIN), rangesOf([0x41, 0x42, 0x2010, 0x2013, 0x2014, 0x3000]))).toEqual([
      [0x41, 0x42],
      [0x2010, 0x2010],
      [0x2013, 0x2014],
    ]);
  });

  it('fetches only the subsets the sheet uses', () => {
    const sans = facesFor(FACES, 'Alegreya Sans', 400);
    expect(facesNeeded(sans, codePointsOf('Veylan Ostré'))).toEqual([sans[1]]);
    expect(facesNeeded(sans, codePointsOf('Łukasz'))).toEqual(sans);
    expect(facesNeeded(sans, [])).toEqual([sans[0]]);
  });

  it('splits a text into runs by the subset holding each character', () => {
    const subsets = facesFor(FACES, 'Alegreya Sans', 400).map((found) => found.ranges);
    expect(subsetRuns(subsets, 'Brom')).toEqual([{ subset: 1, text: 'Brom' }]);
    expect(subsetRuns(subsets, 'Łukasz Dvořák')).toEqual([
      { subset: 0, text: 'Ł' },
      { subset: 1, text: 'ukasz Dvo' },
      { subset: 0, text: 'ř' },
      { subset: 1, text: 'ák' },
    ]);
    expect(subsetRuns(subsets, 'Жар')).toEqual([{ subset: -1, text: 'Жар' }]);
    expect(subsetRuns([[[0, 0x10ffff]], [[0x41, 0x41]]], 'AbA')).toEqual([{ subset: 0, text: 'AbA' }]);
    expect(subsetRuns([], 'Brom')).toEqual([{ subset: -1, text: 'Brom' }]);
    expect(subsetRuns(subsets, '')).toEqual([]);
  });

  it('replaces characters the built-in fonts cannot encode', () => {
    expect(toWinAnsi('Veylan Ostré – “Œuvre” €5…')).toBe('Veylan Ostré – “Œuvre” €5…');
    expect(toWinAnsi('Łukasz → Жаров 🙂')).toBe('?ukasz ? ????? ?');
  });

  it('collects the characters of every string in a value', () => {
    expect([...codePointsOf({ title: 'ab', pages: [{ cells: ['b', 'é'] }], count: 3 })]).toEqual([0x61, 0x62, 0xe9]);
  });

  it('names variable font instances and the built-in stand-ins', () => {
    expect(instanceName(400)).toBe('Regular');
    expect(instanceName(700)).toBe('Bold');
    expect(instanceName(650)).toBe('SemiBold');
    expect(builtinFor(['Uncial Antiqua', 'Georgia', 'serif'], 400)).toBe('Times-Roman');
    expect(builtinFor(['system-ui', 'sans-serif'], 700)).toBe('Helvetica-Bold');
  });
});

describe('planning the three font roles', () => {
  it('uses the static bold file of a family that has one', () => {
    const plan = planRoles(FACES, wishesOf(['Alegreya Sans', 'system-ui'], ['Alegreya', 'Georgia', 'serif'], 700), codePointsOf('Abc'));
    expect(plan.bold).toMatchObject({ instance: null, synthetic: false, builtin: 'Helvetica-Bold' });
    expect(plan.bold.faces.map((found) => found.url)).toEqual(['https://app.test/_next/static/media/sans-bold.woff2']);
    expect(plan.heading).toMatchObject({ instance: 'Bold', synthetic: false, builtin: 'Times-Bold' });
  });

  it('keeps a variable file at the body weight and thickens its bold, since pdfkit merges its instances', () => {
    const plan = planRoles(FACES, wishesOf(['Alegreya', 'system-ui'], ['Uncial Antiqua', 'Georgia', 'serif'], 400), codePointsOf('Abc'));
    expect(plan.body).toMatchObject({ instance: 'Regular', synthetic: false });
    expect(plan.bold).toMatchObject({ instance: 'Regular', synthetic: true });
    expect(plan.heading).toMatchObject({ instance: null, synthetic: false, builtin: 'Times-Roman' });
  });

  it('leaves a system font to the built-in font', () => {
    const plan = planRoles(FACES, wishesOf(['system-ui', 'sans-serif'], ['system-ui', 'sans-serif'], 700), []);
    expect(plan.body).toEqual({ faces: [], instance: null, synthetic: false, builtin: 'Helvetica' });
    expect(plan.heading.builtin).toBe('Helvetica-Bold');
  });
});

describe('the print files', () => {
  it('swaps the static subsets of a family and weight for one print file covering the same characters', () => {
    const faces = withPrintFiles(FACES, PRINT_FONT_FILES, 'https://app.test/character/');
    expect(faces.map((found) => found.url)).toEqual([
      'https://app.test/fonts/alegreya-sans/AlegreyaSans-Regular.ttf',
      'https://app.test/fonts/alegreya-sans/AlegreyaSans-Bold.ttf',
      'https://app.test/_next/static/media/alegreya.woff2',
      'https://app.test/fonts/uncial-antiqua/UncialAntiqua-Regular.ttf',
    ]);
    expect(faces[0]).toEqual({
      family: 'Alegreya Sans',
      weights: [400, 400],
      url: 'https://app.test/fonts/alegreya-sans/AlegreyaSans-Regular.ttf',
      ranges: [...parseUnicodeRange(LATIN_EXT), ...parseUnicodeRange(LATIN)],
    });
    expect(faces[2]).toBe(FACES[3]);
  });

  it('keeps faces whose family or weight has no print file', () => {
    const faces = [face('"Alegreya Sans"', '500', 'sans-medium.woff2'), face('"Alegreya Sans"', '400 700', 'sans-variable.woff2'), face('Lora', '400', 'lora.woff2')];
    expect(withPrintFiles(faces, PRINT_FONT_FILES, 'https://app.test/')).toEqual(faces);
  });

  it('plans each print file for its family and weight', () => {
    const faces = withPrintFiles(
      PRINT_FONT_FILES.map((file) => face(`"${file.family}"`, String(file.weight), `${file.path.slice(1).replaceAll('/', '-')}.woff2`)),
      PRINT_FONT_FILES,
      'https://app.test/',
    );
    for (const file of PRINT_FONT_FILES) {
      const plan = planRoles(faces, wishesOf([file.family, 'serif'], [file.family, 'serif'], file.weight), codePointsOf('Brom'));
      expect(plan.heading.faces.map((found) => found.url), file.path).toEqual([`https://app.test${file.path}`]);
      expect(plan.heading).toMatchObject({ instance: null, synthetic: false });
    }
  });

  it('thickens the regular file of a family without a bold one', () => {
    const faces = withPrintFiles([face('Uncial Antiqua', '400', 'uncial.woff2')], PRINT_FONT_FILES, 'https://app.test/');
    const plan = planRoles(faces, wishesOf(['Uncial Antiqua', 'serif'], ['Uncial Antiqua', 'serif'], 400), codePointsOf('Brom'));
    expect(plan.bold.faces.map((found) => found.url)).toEqual(['https://app.test/fonts/uncial-antiqua/UncialAntiqua-Regular.ttf']);
    expect(plan.bold).toMatchObject({ instance: null, synthetic: true, builtin: 'Times-Bold' });
  });
});
