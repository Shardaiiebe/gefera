import { parseFace, parseFamilies, planRoles, PRINT_FONT_FILES, wishesOf, withPrintFiles, type Face, type RolePlan } from './fontFaces';
import type { FontFile, RoleFont, SheetFonts } from './pdfRender';

function readFaces(document: Document): Face[] {
  const faces: Face[] = [];
  for (const sheet of document.styleSheets) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of rules) {
      if (rule instanceof CSSFontFaceRule) {
        const face = parseFace(
          {
            family: rule.style.getPropertyValue('font-family'),
            weight: rule.style.getPropertyValue('font-weight'),
            style: rule.style.getPropertyValue('font-style'),
            src: rule.style.getPropertyValue('src'),
            unicodeRange: rule.style.getPropertyValue('unicode-range'),
          },
          sheet.href ?? document.baseURI,
        );
        if (face !== null) {
          faces.push(face);
        }
      }
    }
  }
  return faces;
}

async function fetchBytes(url: string): Promise<Uint8Array | null> {
  try {
    const response = await fetch(url);
    return response.ok ? new Uint8Array(await response.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

type FetchFile = (url: string) => Promise<Uint8Array | null>;

// Roles that share a file, such as body and bold of a variable font, share one fetch and the same bytes.
function fetchOnce(): FetchFile {
  const fetches = new Map<string, Promise<Uint8Array | null>>();
  return (url) => {
    const known = fetches.get(url) ?? fetchBytes(url);
    fetches.set(url, known);
    return known;
  };
}

async function loadFile(face: Face, fetchFile: FetchFile): Promise<FontFile | null> {
  const bytes = await fetchFile(face.url);
  return bytes === null ? null : { bytes, ranges: face.ranges };
}

async function loadRole({ faces, instance, synthetic, builtin }: RolePlan, fetchFile: FetchFile): Promise<RoleFont | null> {
  const files = await Promise.all(faces.map((face) => loadFile(face, fetchFile)));
  const loaded = files.filter((file) => file !== null);
  return loaded.length < files.length ? null : { files: loaded, instance, synthetic, builtin };
}

function builtinOnly({ builtin }: RolePlan): RoleFont {
  return { files: [], instance: null, synthetic: false, builtin };
}

function numberOr(value: string, fallback: number): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

// The fonts of the active Looks set, read from the root's font tokens and the @font-face rules next/font emits, with
// the TTF copies in public/fonts standing in for the static WOFF2 files. A family without an @font-face rule is a system font that can't be embedded: the built-in font stands in for it.
export async function loadSheetFonts(document: Document, codePoints: Iterable<number>): Promise<SheetFonts> {
  const style = getComputedStyle(document.documentElement);
  const faces = withPrintFiles(readFaces(document), PRINT_FONT_FILES, document.baseURI);
  const plans = planRoles(
    faces,
    wishesOf(
      parseFamilies(style.getPropertyValue('--font-body')),
      parseFamilies(style.getPropertyValue('--font-heading')),
      numberOr(style.getPropertyValue('--font-heading-weight'), 400),
    ),
    codePoints,
  );
  const fetchFile = fetchOnce();
  const [body, bold, heading] = await Promise.all([loadRole(plans.body, fetchFile), loadRole(plans.bold, fetchFile), loadRole(plans.heading, fetchFile)]);
  return {
    roles: {
      body: body ?? builtinOnly(plans.body),
      bold: bold ?? builtinOnly(plans.bold),
      heading: heading ?? builtinOnly(plans.heading),
    },
    headingScale: numberOr(style.getPropertyValue('--font-heading-scale'), 1),
    fallback: faces.length === 0 || body === null || bold === null || heading === null,
  };
}
