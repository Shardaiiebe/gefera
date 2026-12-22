import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deviceSwitch, parseSwitch } from './deviceSwitch';

const KEY = 'gefera.test';

let stored: Map<string, string>;
let target: EventTarget;

function stubStorage(setItem: (key: string, value: string) => void): void {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem,
  });
}

function storageEvent(key: string | null): Event {
  return Object.assign(new Event('storage'), { key });
}

beforeEach(() => {
  stored = new Map();
  target = new EventTarget();
  vi.stubGlobal('window', target);
  stubStorage((key, value) => {
    stored.set(key, value);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('parseSwitch', () => {
  it('reads nothing stored as the default', () => {
    expect(parseSwitch(null, true)).toBe(true);
    expect(parseSwitch(null, false)).toBe(false);
  });

  it('reads a stored choice over the default', () => {
    expect(parseSwitch('false', true)).toBe(false);
    expect(parseSwitch('true', false)).toBe(true);
  });

  it('reads anything else as the default', () => {
    expect(parseSwitch('yes', false)).toBe(false);
    expect(parseSwitch('', true)).toBe(true);
  });
});

describe('deviceSwitch', () => {
  it('starts at its default with nothing saved', () => {
    expect(deviceSwitch(KEY, true).read()).toBe(true);
    expect(deviceSwitch(KEY, false).read()).toBe(false);
  });

  it('reads the saved choice once', () => {
    stored.set(KEY, 'false');
    const getItem = vi.spyOn(localStorage, 'getItem');
    const setting = deviceSwitch(KEY, true);

    expect(setting.read()).toBe(false);
    expect(setting.read()).toBe(false);
    expect(getItem).toHaveBeenCalledTimes(1);
  });

  it('falls back to the default when storage cannot be read', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
    });

    expect(deviceSwitch(KEY, true).read()).toBe(true);
  });

  it('saves a choice and tells subscribers', () => {
    const setting = deviceSwitch(KEY, true);
    const listener = vi.fn();
    setting.subscribe(listener);

    setting.choose(false);

    expect(setting.read()).toBe(false);
    expect(stored.get(KEY)).toBe('false');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('keeps the choice for the session before a failed save throws', () => {
    stubStorage(() => {
      throw new Error('QuotaExceededError');
    });
    const setting = deviceSwitch(KEY, false);
    const listener = vi.fn();
    setting.subscribe(listener);

    expect(() => {
      setting.choose(true);
    }).toThrow('QuotaExceededError');
    expect(setting.read()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('adds one storage listener for all subscribers and removes it with the last', () => {
    const add = vi.spyOn(target, 'addEventListener');
    const remove = vi.spyOn(target, 'removeEventListener');
    const setting = deviceSwitch(KEY, true);

    const unsubscribeFirst = setting.subscribe(vi.fn());
    const unsubscribeSecond = setting.subscribe(vi.fn());
    expect(add).toHaveBeenCalledTimes(1);

    unsubscribeFirst();
    expect(remove).not.toHaveBeenCalled();
    unsubscribeSecond();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('reads a choice saved in another tab', () => {
    const setting = deviceSwitch(KEY, true);
    expect(setting.read()).toBe(true);
    const listener = vi.fn();
    setting.subscribe(listener);
    stored.set(KEY, 'false');

    target.dispatchEvent(storageEvent(KEY));

    expect(listener).toHaveBeenCalledTimes(1);
    expect(setting.read()).toBe(false);
  });

  it('goes back to the default when another tab clears storage', () => {
    stored.set(KEY, 'true');
    const setting = deviceSwitch(KEY, false);
    expect(setting.read()).toBe(true);
    const listener = vi.fn();
    setting.subscribe(listener);
    stored.clear();

    target.dispatchEvent(storageEvent(null));

    expect(listener).toHaveBeenCalledTimes(1);
    expect(setting.read()).toBe(false);
  });

  it('ignores changes to other keys and stops after unsubscribing', () => {
    const setting = deviceSwitch(KEY, true);
    const listener = vi.fn();
    const unsubscribe = setting.subscribe(listener);

    target.dispatchEvent(storageEvent('gefera.other'));
    unsubscribe();
    target.dispatchEvent(storageEvent(KEY));

    expect(listener).not.toHaveBeenCalled();
  });
});
