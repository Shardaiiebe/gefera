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

async function loadSettings() {
  vi.resetModules();
  return import('./diceSettings');
}

describe('dice settings', () => {
  it('throw dice and keep sound and vibration off at first', async () => {
    const { diceFeelSetting, throwDiceSetting } = await loadSettings();

    expect(throwDiceSetting.read()).toBe(true);
    expect(diceFeelSetting.read()).toBe(false);
  });

  it('save each switch on its own', async () => {
    const { diceFeelSetting, throwDiceSetting } = await loadSettings();

    throwDiceSetting.choose(false);
    diceFeelSetting.choose(true);

    expect(stored).toEqual(
      new Map([
        ['gefera.throwDice', 'false'],
        ['gefera.diceSoundAndVibration', 'true'],
      ]),
    );
    expect(throwDiceSetting.read()).toBe(false);
    expect(diceFeelSetting.read()).toBe(true);
  });
});
