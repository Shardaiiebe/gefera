import { describe, expect, it } from 'vitest';
import {
  applyLooks,
  DEFAULT_LOOKS,
  LOOK_CHOICES,
  parseLooks,
  serializeLooks,
  withLook,
  type LookKey,
  type Looks,
} from './looks';

const KEYS = Object.keys(LOOK_CHOICES) as LookKey[];

const CHOSEN: Looks = { theme: 'dark', palette: 'garnet', fonts: 'fell', buttons: 'notched' };

function rootAttributes(looks: Looks, start: Record<string, string> = {}): Record<string, string> {
  const attributes = new Map(Object.entries(start));
  applyLooks(
    {
      setAttribute: (name, value) => {
        attributes.set(name, value);
      },
      removeAttribute: (name) => {
        attributes.delete(name);
      },
    },
    looks,
  );
  return Object.fromEntries(attributes);
}

describe('parseLooks', () => {
  it('covers every look', () => {
    expect(KEYS).toEqual(['theme', 'palette', 'fonts', 'buttons']);
  });

  describe.each(KEYS)('%s', (key) => {
    it.each(LOOK_CHOICES[key])('reads %s', (value) => {
      expect(parseLooks(JSON.stringify({ [key]: value }))).toEqual({ ...DEFAULT_LOOKS, [key]: value });
    });

    it.each([['an unknown value', 'purple'], ['a number', 3], ['null', null], ['a different case', 'DARK']])(
      'falls back to the default for %s',
      (_label, value) => {
        expect(parseLooks(JSON.stringify({ ...CHOSEN, [key]: value }))).toEqual({ ...CHOSEN, [key]: DEFAULT_LOOKS[key] });
      },
    );
  });

  it('reads a full choice', () => {
    expect(parseLooks(serializeLooks(CHOSEN))).toEqual(CHOSEN);
  });

  it.each([
    ['nothing stored', null],
    ['an empty value', ''],
    ['broken JSON', '{"theme":"dark"'],
    ['plain text', 'dark'],
    ['a JSON string', '"dark"'],
    ['a JSON number', '4'],
    ['JSON null', 'null'],
    ['a JSON array', '["dark"]'],
    ['an empty object', '{}'],
  ])('gives all defaults for %s', (_label, raw) => {
    expect(parseLooks(raw)).toEqual(DEFAULT_LOOKS);
  });

  it('ignores fields it does not know', () => {
    expect(parseLooks(JSON.stringify({ ...CHOSEN, colour: 'red' }))).toEqual(CHOSEN);
  });

  it('returns a new object every time', () => {
    const first = parseLooks(null);
    first.theme = 'dark';
    expect(parseLooks(null)).toEqual(DEFAULT_LOOKS);
  });
});

describe('withLook', () => {
  it('changes one look and keeps the others', () => {
    expect(withLook(CHOSEN, 'palette', 'moss')).toEqual({ ...CHOSEN, palette: 'moss' });
  });

  it('leaves the given looks unchanged', () => {
    const looks = { ...CHOSEN };
    withLook(looks, 'theme', 'light');
    expect(looks).toEqual(CHOSEN);
  });
});

describe('applyLooks', () => {
  it('sets every look on the root', () => {
    expect(rootAttributes(CHOSEN)).toEqual({
      'data-theme': 'dark',
      'data-palette': 'garnet',
      'data-fonts': 'fell',
      'data-buttons': 'notched',
    });
  });

  it('removes the theme to follow the system', () => {
    expect(rootAttributes({ ...CHOSEN, theme: 'system' }, { 'data-theme': 'dark', lang: 'en' })).toEqual({
      lang: 'en',
      'data-palette': 'garnet',
      'data-fonts': 'fell',
      'data-buttons': 'notched',
    });
  });
});
