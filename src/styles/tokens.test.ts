import { fileURLToPath } from 'node:url';
import { compile, compileString } from 'sass';
import { describe, expect, it } from 'vitest';
import { BUTTON_SHAPES, FONT_SETS, PALETTES, THEMES, type Palette, type Theme } from '@/looks/looks';
import { contrastRatio } from './contrast';

interface Rule {
  selectors: string[];
  media: string | undefined;
  declarations: [string, string][];
}

type Attributes = Partial<Record<string, string>>;
type Tokens = Map<string, string>;

const STYLES_DIR = fileURLToPath(new URL('.', import.meta.url));
const DARK_SYSTEM = '(prefers-color-scheme: dark)';
const COLOUR_KEYS = [
  'color-scheme',
  '--color-surface',
  '--color-surface-raised',
  '--color-surface-tappable',
  '--color-text',
  '--color-text-muted',
  '--color-border',
  '--color-input-border',
  '--color-accent',
  '--color-on-accent',
  '--color-danger',
  '--color-on-danger',
  '--color-backdrop',
];

const GAME_COLOUR_KEYS = [
  '--color-damage-acid',
  '--color-damage-physical',
  '--color-damage-cold',
  '--color-damage-fire',
  '--color-damage-force',
  '--color-damage-lightning',
  '--color-damage-necrotic',
  '--color-damage-poison',
  '--color-damage-psychic',
  '--color-damage-radiant',
  '--color-damage-thunder',
  '--color-healing',
  '--color-hp',
  '--color-temp-hp',
];

const DERIVED_KEYS = ['--color-danger-surface', '--color-danger-border', '--color-accent-tint'];

function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of text) {
    if (char === '(') depth++;
    if (char === ')') depth--;
    if (char === separator && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  parts.push(current.trim());
  return parts.filter((part) => part !== '');
}

function parseRules(css: string): Rule[] {
  const rules: Rule[] = [];
  let media: string | undefined;
  let selectors: string[] | undefined;
  let buffer = '';
  for (const char of css) {
    if (char === '{') {
      const prelude = buffer.trim().replace(/['"]/g, '');
      if (prelude.startsWith('@media')) {
        media = prelude.slice('@media'.length).trim();
      } else {
        selectors = splitTopLevel(prelude, ',');
      }
      buffer = '';
    } else if (char === '}') {
      if (selectors === undefined) {
        media = undefined;
      } else {
        const declarations = splitTopLevel(buffer, ';').map((declaration): [string, string] => {
          const colon = declaration.indexOf(':');
          return [declaration.slice(0, colon).trim(), declaration.slice(colon + 1).replace(/\s+/g, ' ').trim()];
        });
        rules.push({ selectors, media, declarations });
        selectors = undefined;
      }
      buffer = '';
    } else {
      buffer += char;
    }
  }
  return rules;
}

const SIMPLE_SELECTOR = /:root|:not\(\[([\w-]+)=([\w-]+)\]\)|\[([\w-]+)(?:=([\w-]+))?\]/y;

function matchesCompound(compound: string, attributes: Attributes, isRoot: boolean): boolean {
  let matches = true;
  SIMPLE_SELECTOR.lastIndex = 0;
  while (SIMPLE_SELECTOR.lastIndex < compound.length) {
    const match = SIMPLE_SELECTOR.exec(compound);
    if (match === null) {
      throw new Error(`Unsupported selector: ${compound}`);
    }
    const [simple, notName, notValue, name, value] = match;
    if (simple === ':root') {
      matches &&= isRoot;
    } else if (notName !== undefined) {
      matches &&= attributes[notName] !== notValue;
    } else if (name !== undefined) {
      matches &&= value === undefined ? attributes[name] !== undefined : attributes[name] === value;
    }
  }
  return matches;
}

interface Element {
  attributes: Attributes;
  parent?: Element;
}

function specificityAndMatch(selector: string, element: Element): { matches: boolean; specificity: number } {
  const where = /^:where\((.*)\)$/.exec(selector);
  const inner = where?.[1] ?? selector;
  const compounds = inner.split(/\s+/);
  const [first, second] = compounds;
  let matches: boolean;
  if (compounds.length === 1 && first !== undefined) {
    matches = matchesCompound(first, element.attributes, element.parent === undefined);
  } else if (compounds.length === 2 && first !== undefined && second !== undefined) {
    matches =
      element.parent !== undefined &&
      matchesCompound(first, element.parent.attributes, element.parent.parent === undefined) &&
      matchesCompound(second, element.attributes, false);
  } else {
    throw new Error(`Unsupported selector: ${selector}`);
  }
  return { matches, specificity: where === null ? 1 : 0 };
}

function resolve(rules: Rule[], element: Element, darkSystem: boolean): Tokens {
  const tokens: Tokens = element.parent === undefined ? new Map<string, string>() : resolve(rules, element.parent, darkSystem);
  const applied: { specificity: number; declarations: [string, string][] }[] = [];
  for (const rule of rules) {
    if (rule.media !== undefined && !(rule.media === DARK_SYSTEM && darkSystem)) {
      continue;
    }
    const specificities = rule.selectors
      .map((selector) => specificityAndMatch(selector, element))
      .filter(({ matches }) => matches)
      .map(({ specificity }) => specificity);
    if (specificities.length > 0) {
      applied.push({ specificity: Math.max(...specificities), declarations: rule.declarations });
    }
  }
  applied.sort((a, b) => a.specificity - b.specificity);
  for (const { declarations } of applied) {
    for (const [property, value] of declarations) {
      tokens.set(property, value);
    }
  }
  return tokens;
}

function colours(tokens: Tokens): Record<string, string | undefined> {
  return Object.fromEntries(COLOUR_KEYS.map((key) => [key, tokens.get(key)]));
}

function gameColours(tokens: Tokens): Record<string, string | undefined> {
  return Object.fromEntries(GAME_COLOUR_KEYS.map((key) => [key, tokens.get(key)]));
}

function themeColours(tokens: Tokens): Record<string, string | undefined> {
  return { ...colours(tokens), ...gameColours(tokens) };
}

function mixinTokens(palette: Palette | 'game-colours', theme: Theme): Tokens {
  const css = compileString(`@use 'tokens';\n.probe { @include tokens.${palette}-${theme}; }`, {
    loadPaths: [STYLES_DIR],
    style: 'expanded',
  }).css;
  const probe = parseRules(css).find((rule) => rule.selectors.includes('.probe'));
  return new Map(probe?.declarations);
}

function token(tokens: Tokens, key: string): string {
  const value = tokens.get(key);
  if (value === undefined) {
    throw new Error(`Missing token ${key}`);
  }
  return value;
}

function mixColours(base: string, colour: string, share: number): string {
  const mixed = [1, 3, 5]
    .map((start) => {
      const channel = (hex: string) => parseInt(hex.slice(start, start + 2), 16);
      return Math.round(channel(base) * (1 - share) + channel(colour) * share)
        .toString(16)
        .padStart(2, '0');
    })
    .join('');
  return `#${mixed}`;
}

const rules = parseRules(compile(`${STYLES_DIR}tokens.scss`, { style: 'expanded' }).css);
const onRoot = (attributes: Attributes, darkSystem: boolean) => resolve(rules, { attributes }, darkSystem);
const BADGE_FILL_SHARE = parseFloat(token(onRoot({}, false), '--badge-fill-share')) / 100;

const TODAY_LIGHT = {
  'color-scheme': 'light',
  '--color-surface': '#faf7f2',
  '--color-surface-raised': '#ffffff',
  '--color-surface-tappable': '#f2e8e6',
  '--color-text': '#1d1a16',
  '--color-text-muted': '#625a50',
  '--color-border': '#ddd5c8',
  '--color-input-border': '#8a8073',
  '--color-accent': '#8b2f1c',
  '--color-on-accent': '#ffffff',
  '--color-danger': '#b42318',
  '--color-on-danger': '#ffffff',
  '--color-backdrop': '#1d1a1680',
};

const TODAY_DARK = {
  'color-scheme': 'dark',
  '--color-surface': '#16130f',
  '--color-surface-raised': '#221e19',
  '--color-surface-tappable': '#2a221c',
  '--color-text': '#ece6dc',
  '--color-text-muted': '#a89f92',
  '--color-border': '#3a342c',
  '--color-input-border': '#857a6c',
  '--color-accent': '#e08a6b',
  '--color-on-accent': '#1d1a16',
  '--color-danger': '#f97066',
  '--color-on-danger': '#1d1a16',
  '--color-backdrop': '#000000b3',
};

describe('tokens.scss colour cascade', () => {
  it('keeps the colours of today without attributes', () => {
    expect(colours(onRoot({}, false))).toEqual(TODAY_LIGHT);
    expect(colours(onRoot({}, true))).toEqual(TODAY_DARK);
    expect(gameColours(onRoot({}, false))).toEqual(gameColours(mixinTokens('game-colours', 'light')));
    expect(gameColours(onRoot({}, true))).toEqual(gameColours(mixinTokens('game-colours', 'dark')));
  });

  it('lets the theme override the system without a palette', () => {
    expect(colours(onRoot({ 'data-theme': 'dark' }, false))).toEqual(TODAY_DARK);
    expect(colours(onRoot({ 'data-theme': 'light' }, true))).toEqual(TODAY_LIGHT);
    expect(gameColours(onRoot({ 'data-theme': 'dark' }, false))).toEqual(gameColours(mixinTokens('game-colours', 'dark')));
    expect(gameColours(onRoot({ 'data-theme': 'light' }, true))).toEqual(gameColours(mixinTokens('game-colours', 'light')));
  });

  describe.each(PALETTES)('palette %s', (palette) => {
    const light = { ...colours(mixinTokens(palette, 'light')), ...gameColours(mixinTokens('game-colours', 'light')) };
    const dark = { ...colours(mixinTokens(palette, 'dark')), ...gameColours(mixinTokens('game-colours', 'dark')) };

    it.each([
      ['no theme on a light system', undefined, false, light],
      ['no theme on a dark system', undefined, true, dark],
      ['theme light on a light system', 'light', false, light],
      ['theme light on a dark system', 'light', true, light],
      ['theme dark on a light system', 'dark', false, dark],
      ['theme dark on a dark system', 'dark', true, dark],
    ])('uses the right set with %s', (_label, theme, darkSystem, expected) => {
      const attributes = theme === undefined ? { 'data-palette': palette } : { 'data-palette': palette, 'data-theme': theme };
      expect(themeColours(onRoot(attributes, darkSystem))).toEqual(expected);
    });

    it.each([
      ['a light root', {}, false, light],
      ['a dark system', {}, true, dark],
      ['a dark root on a light system', { 'data-theme': 'dark' }, false, dark],
      ['a light root on a dark system', { 'data-theme': 'light' }, true, light],
      ['a garnet dark root', { 'data-palette': 'garnet', 'data-theme': 'dark' }, false, dark],
    ])('follows the theme of %s on a sample element', (_label, rootAttributes, darkSystem, expected) => {
      const sample = { attributes: { 'data-palette': palette }, parent: { attributes: rootAttributes } };
      expect(themeColours(resolve(rules, sample, darkSystem))).toEqual(expected);
    });
  });

  it('declares every colour token in every palette and theme', () => {
    for (const palette of PALETTES) {
      for (const theme of THEMES) {
        expect([...mixinTokens(palette, theme).keys()].sort(), `${palette} ${theme}`).toEqual([...COLOUR_KEYS].sort());
      }
    }
  });

  it('declares every game colour for light and dark', () => {
    for (const theme of THEMES) {
      expect([...mixinTokens('game-colours', theme).keys()].sort(), theme).toEqual([...GAME_COLOUR_KEYS].sort());
    }
  });

  it('matches hearth to the colours of today', () => {
    expect(colours(mixinTokens('hearth', 'light'))).toEqual(TODAY_LIGHT);
    expect(colours(mixinTokens('hearth', 'dark'))).toEqual(TODAY_DARK);
  });

  it('wraps every colour rule in :where so the cascade stays flat', () => {
    const colourRules = rules.filter((rule) =>
      rule.declarations.some(([property]) => COLOUR_KEYS.includes(property) || GAME_COLOUR_KEYS.includes(property)),
    );
    expect(colourRules.length).toBeGreaterThan(0);
    for (const rule of colourRules) {
      for (const selector of rule.selectors) {
        expect(selector).toMatch(/^:where\(.*\)$/);
      }
    }
  });

  it('recomputes the derived tokens for every attribute that changes a base colour', () => {
    const derived = rules.filter((rule) => rule.declarations.some(([property]) => DERIVED_KEYS.includes(property)));
    expect(derived).toHaveLength(1);
    expect(derived[0]?.selectors).toEqual(
      expect.arrayContaining([':root', '[data-theme]', '[data-palette]', '[data-buttons]']),
    );
  });
});

describe('tokens.scss shapes and fonts', () => {
  it('uses Soft and Native without attributes', () => {
    const none = onRoot({}, false);
    const soft = onRoot({ 'data-buttons': 'soft', 'data-fonts': 'native' }, false);
    expect(token(none, '--radius-card')).toBe('0.75rem');
    expect(none).toEqual(soft);
  });

  it.each([
    ['button shape', 'data-buttons', BUTTON_SHAPES],
    ['font set', 'data-fonts', FONT_SETS],
  ] as const)('declares the same tokens in every %s as in the default', (_label, attribute, values) => {
    const declared = (value: string) => {
      const rule = rules.find(
        (candidate) => candidate.media === undefined && candidate.selectors.includes(`:where([${attribute}=${value}])`),
      );
      return rule?.declarations.map(([property]) => property).sort();
    };
    const [defaultValue, ...others] = values;
    const defaults = declared(defaultValue);
    expect(defaults?.length).toBeGreaterThan(0);
    expect(rules.find((rule) => rule.selectors.includes(`:where([${attribute}=${defaultValue}])`))?.selectors).toContain(
      ':where(:root)',
    );
    for (const value of others) {
      expect(declared(value), value).toEqual(defaults);
    }
  });

  it('switches shape and fonts by attribute', () => {
    const tokens = onRoot({ 'data-buttons': 'seal', 'data-fonts': 'insular' }, false);
    expect(token(tokens, '--radius-button')).toBe('2px');
    expect(token(tokens, '--button-text-transform')).toBe('uppercase');
    expect(token(tokens, '--font-heading')).toBe('var(--font-uncial-antiqua), Georgia, serif');
  });

  it('keeps heading numbers at body size in Native', () => {
    expect(token(onRoot({}, false), '--font-heading-number-scale')).toBe('1');
  });

  it('uses Atkinson Hyperlegible for headings and body in Clear', () => {
    const tokens = onRoot({ 'data-fonts': 'clear' }, false);
    const atkinson = /^var\(--font-atkinson-hyperlegible\), system-ui, /;
    expect(token(tokens, '--font-heading')).toMatch(atkinson);
    expect(token(tokens, '--font-body')).toMatch(atkinson);
    expect(token(tokens, '--font-heading-weight')).toBe('var(--font-weight-bold)');
  });
});

describe('tokens.scss contrast', () => {
  const pairs = PALETTES.flatMap((palette) => THEMES.map((theme) => [palette, theme] as const));

  it('covers all ten palette and theme pairs', () => {
    expect(pairs).toHaveLength(10);
  });

  describe.each(pairs)('%s %s', (palette, theme) => {
    const tokens = mixinTokens(palette, theme);
    const ratio = (foreground: string, background: string) =>
      contrastRatio(token(tokens, foreground), token(tokens, background));

    it.each(['--color-surface', '--color-surface-raised', '--color-surface-tappable'])(
      'reads text, muted, accent and danger on %s',
      (background) => {
        for (const foreground of ['--color-text', '--color-text-muted', '--color-accent', '--color-danger']) {
          expect(ratio(foreground, background), foreground).toBeGreaterThanOrEqual(4.5);
        }
      },
    );

    it('washes the raised surface with the accent for tappable cards', () => {
      const share = theme === 'light' ? 0.11 : 0.04;
      const mixed = mixColours(token(tokens, '--color-surface-raised'), token(tokens, '--color-accent'), share);
      expect(token(tokens, '--color-surface-tappable')).toBe(mixed);
    });

    it('reads text on accent and danger', () => {
      expect(ratio('--color-on-accent', '--color-accent')).toBeGreaterThanOrEqual(4.5);
      expect(ratio('--color-on-danger', '--color-danger')).toBeGreaterThanOrEqual(4.5);
    });

    it.each(['--color-surface', '--color-surface-raised', '--color-surface-tappable'])('shows field borders on %s', (background) => {
      expect(ratio('--color-input-border', background)).toBeGreaterThanOrEqual(3);
    });

    // WCAG 2.2 SC 1.4.11 Non-text Contrast: icons and bars need 3:1 against what they sit on.
    it.each(['--color-surface', '--color-surface-raised', '--color-surface-tappable'])(
      'shows the game colours on %s',
      (background) => {
        const applied = onRoot({ 'data-palette': palette, 'data-theme': theme }, false);
        for (const foreground of GAME_COLOUR_KEYS) {
          expect(contrastRatio(token(applied, foreground), token(applied, background)), foreground).toBeGreaterThanOrEqual(3);
        }
      },
    );

    it('shows each badge colour on its own badge fill', () => {
      const applied = onRoot({ 'data-palette': palette, 'data-theme': theme }, false);
      for (const foreground of [...GAME_COLOUR_KEYS, '--color-accent', '--color-text-muted', '--color-text']) {
        const colour = token(applied, foreground);
        const fill = mixColours(token(applied, '--color-surface'), colour, BADGE_FILL_SHARE);
        expect(contrastRatio(colour, fill), foreground).toBeGreaterThanOrEqual(3);
      }
    });

    it.each(['--color-surface', '--color-surface-raised', '--color-surface-tappable'])(
      'reads the temporary HP colour as text on %s',
      (background) => {
        const applied = onRoot({ 'data-palette': palette, 'data-theme': theme }, false);
        expect(contrastRatio(token(applied, '--color-temp-hp'), token(applied, background))).toBeGreaterThanOrEqual(4.5);
      },
    );

    it('shows accent icons on a secondary button in every button shape', () => {
      for (const shape of BUTTON_SHAPES) {
        const share = parseFloat(token(onRoot({ 'data-buttons': shape }, false), '--button-secondary-tint')) / 100;
        const button = mixColours(token(tokens, '--color-surface-raised'), token(tokens, '--color-accent'), share);
        expect(contrastRatio(token(tokens, '--color-accent'), button), shape).toBeGreaterThanOrEqual(3);
      }
    });
  });
});
