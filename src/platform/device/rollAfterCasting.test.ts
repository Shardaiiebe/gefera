import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let stored: Map<string, string>;

beforeEach(() => {
  stored = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => {
      stored.set(key, value);
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function readStored(raw: string | null) {
  if (raw !== null) {
    stored.set('gefera.rollAfterCasting', raw);
  }
  vi.resetModules();
  const { rollAfterCastingSetting } = await import('./rollAfterCasting');
  return rollAfterCastingSetting.read();
}

describe('rollAfterCastingSetting', () => {
  it('reads nothing stored as off', async () => {
    expect(await readStored(null)).toBe(false);
  });

  it('reads a stored choice', async () => {
    expect(await readStored('true')).toBe(true);
    expect(await readStored('false')).toBe(false);
  });

  it('reads anything else as off', async () => {
    expect(await readStored('yes')).toBe(false);
  });
});
