import { z } from '@/domain/zodConfig';

export const PALETTES = ['hearth', 'woad', 'lantern', 'moss', 'garnet'] as const;
export const FONT_SETS = ['native', 'clear', 'insular', 'bookhand', 'fell', 'blackletter'] as const;
export const BUTTON_SHAPES = ['soft', 'pill', 'seal', 'notched'] as const;
export const THEMES = ['light', 'dark'] as const;
export const THEME_CHOICES = ['system', 'light', 'dark'] as const;

export type Palette = (typeof PALETTES)[number];
export type FontSet = (typeof FONT_SETS)[number];
export type ButtonShape = (typeof BUTTON_SHAPES)[number];
export type Theme = (typeof THEMES)[number];
export type ThemeChoice = (typeof THEME_CHOICES)[number];

export interface Looks {
  theme: ThemeChoice;
  palette: Palette;
  fonts: FontSet;
  buttons: ButtonShape;
}

export type LookKey = keyof Looks;

export const DEFAULT_LOOKS: Readonly<Looks> = { theme: 'system', palette: 'hearth', fonts: 'native', buttons: 'soft' };

export const LOOK_CHOICES: { readonly [K in LookKey]: readonly Looks[K][] } = {
  theme: THEME_CHOICES,
  palette: PALETTES,
  fonts: FONT_SETS,
  buttons: BUTTON_SHAPES,
};

export const LOOK_ATTRIBUTES: Readonly<Record<LookKey, string>> = {
  theme: 'data-theme',
  palette: 'data-palette',
  fonts: 'data-fonts',
  buttons: 'data-buttons',
};

export const SYSTEM_THEME = 'system' satisfies ThemeChoice;

const looksSchema = z
  .object({
    theme: z.enum(THEME_CHOICES).catch(DEFAULT_LOOKS.theme),
    palette: z.enum(PALETTES).catch(DEFAULT_LOOKS.palette),
    fonts: z.enum(FONT_SETS).catch(DEFAULT_LOOKS.fonts),
    buttons: z.enum(BUTTON_SHAPES).catch(DEFAULT_LOOKS.buttons),
  })
  .catch(() => ({ ...DEFAULT_LOOKS }));

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function parseLooks(raw: string | null): Looks {
  return looksSchema.parse(raw === null ? null : parseJson(raw));
}

export function withLook<K extends LookKey>(looks: Looks, key: K, value: Looks[K]): Looks {
  const next = { ...looks };
  next[key] = value;
  return next;
}

export function serializeLooks(looks: Looks): string {
  return JSON.stringify(looks);
}

export interface LooksRoot {
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}

// Follow system is the absence of data-theme, so the stylesheet's prefers-color-scheme rules apply.
export function applyLooks(root: LooksRoot, looks: Looks): void {
  if (looks.theme === SYSTEM_THEME) {
    root.removeAttribute(LOOK_ATTRIBUTES.theme);
  } else {
    root.setAttribute(LOOK_ATTRIBUTES.theme, looks.theme);
  }
  root.setAttribute(LOOK_ATTRIBUTES.palette, looks.palette);
  root.setAttribute(LOOK_ATTRIBUTES.fonts, looks.fonts);
  root.setAttribute(LOOK_ATTRIBUTES.buttons, looks.buttons);
}
