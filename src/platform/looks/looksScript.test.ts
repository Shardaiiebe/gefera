import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { applyLooks, LOOK_CHOICES, parseLooks, type LookKey } from '@/looks/looks';
import { LOOKS_KEY, LOOKS_SCRIPT } from './looksScript';

type Attributes = Record<string, string>;

function attributeRoot(attributes: Map<string, string>) {
  return {
    setAttribute: (name: string, value: string) => {
      attributes.set(name, value);
    },
    removeAttribute: (name: string) => {
      attributes.delete(name);
    },
  };
}

function runScript(getItem: (key: string) => string | null, start: Attributes = {}): Attributes {
  const attributes = new Map(Object.entries(start));
  runInNewContext(LOOKS_SCRIPT, {
    localStorage: { getItem },
    document: { documentElement: attributeRoot(attributes) },
  });
  return Object.fromEntries(attributes);
}

function expected(raw: string | null, start: Attributes = {}): Attributes {
  const attributes = new Map(Object.entries(start));
  applyLooks(attributeRoot(attributes), parseLooks(raw));
  return Object.fromEntries(attributes);
}

const VALID = (Object.keys(LOOK_CHOICES) as LookKey[]).flatMap((key) =>
  LOOK_CHOICES[key].map((value) => JSON.stringify({ [key]: value })),
);

const STORED: (string | null)[] = [
  ...VALID,
  null,
  '',
  '{"theme":"dark"',
  'dark',
  '"dark"',
  '4',
  'null',
  'true',
  '["dark"]',
  '{}',
  '{"theme":"purple","palette":"woad","fonts":7,"buttons":null}',
  '{"theme":"light","palette":"moss","fonts":"blackletter","buttons":"seal","extra":"x"}',
  '{"theme":"system","palette":"lantern","fonts":"insular","buttons":"pill"}',
  '{"theme":"dark","palette":"woad","fonts":"clear","buttons":"notched"}',
  '{"theme":["dark"],"palette":{"hearth":1},"fonts":"toString","buttons":"constructor"}',
];

describe('LOOKS_SCRIPT', () => {
  it.each(STORED)('sets the same attributes as parseLooks and applyLooks for %s', (raw) => {
    expect(runScript((key) => (key === LOOKS_KEY ? raw : null))).toEqual(expected(raw));
  });

  it('accepts the clear fonts on its own', () => {
    const raw = '{"fonts":"clear"}';
    expect(runScript(() => raw)).toHaveProperty('data-fonts', 'clear');
  });

  it('removes a theme left on the root when following the system', () => {
    const start = { 'data-theme': 'dark', lang: 'en' };
    const raw = '{"theme":"system"}';
    expect(runScript(() => raw, start)).toEqual(expected(raw, start));
  });

  it('reads only its own key', () => {
    const read: string[] = [];
    runScript((key) => {
      read.push(key);
      return null;
    });
    expect(read).toEqual([LOOKS_KEY]);
  });

  it('uses the default look when storage cannot be read', () => {
    expect(
      runScript(() => {
        throw new Error('blocked');
      }),
    ).toEqual(expected(null));
  });

  it('swallows errors', () => {
    expect(() => {
      runInNewContext(LOOKS_SCRIPT, {});
    }).not.toThrow();
  });
});
