import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_LOOKS, serializeLooks, type Looks } from '@/looks/looks';
import { LOOKS_KEY } from './looksScript';

const WOAD: Looks = { ...DEFAULT_LOOKS, palette: 'woad' };
const MOSS: Looks = { ...DEFAULT_LOOKS, palette: 'moss' };

let stored: Map<string, string>;
let target: EventTarget;

function stubStorage(setItem: (key: string, value: string) => void): void {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem,
  });
}

async function loadStore() {
  vi.resetModules();
  return import('./looksStore');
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

describe('currentLooks', () => {
  it('reads the saved look once and keeps returning the same snapshot', async () => {
    stored.set(LOOKS_KEY, serializeLooks(WOAD));
    const { currentLooks } = await loadStore();

    const first = currentLooks();

    expect(first).toEqual(WOAD);
    expect(currentLooks()).toBe(first);
  });

  it('falls back to the default look when storage cannot be read', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
    });
    const { currentLooks } = await loadStore();

    expect(currentLooks()).toEqual(DEFAULT_LOOKS);
  });
});

describe('chooseLooks', () => {
  it('saves the look and tells subscribers', async () => {
    const { chooseLooks, currentLooks, subscribeLooks } = await loadStore();
    const listener = vi.fn();
    subscribeLooks(listener);

    chooseLooks(MOSS);

    expect(currentLooks()).toEqual(MOSS);
    expect(stored.get(LOOKS_KEY)).toBe(serializeLooks(MOSS));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('applies the look before a failed save throws', async () => {
    stubStorage(() => {
      throw new Error('QuotaExceededError');
    });
    const { chooseLooks, currentLooks, subscribeLooks } = await loadStore();
    const listener = vi.fn();
    subscribeLooks(listener);

    expect(() => {
      chooseLooks(MOSS);
    }).toThrow('QuotaExceededError');
    expect(currentLooks()).toEqual(MOSS);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('subscribeLooks', () => {
  it('adds one storage listener for all subscribers and removes it with the last', async () => {
    const add = vi.spyOn(target, 'addEventListener');
    const remove = vi.spyOn(target, 'removeEventListener');
    const { subscribeLooks } = await loadStore();

    const unsubscribeFirst = subscribeLooks(vi.fn());
    const unsubscribeSecond = subscribeLooks(vi.fn());
    expect(add).toHaveBeenCalledTimes(1);

    unsubscribeFirst();
    expect(remove).not.toHaveBeenCalled();
    unsubscribeSecond();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('listens again when a new subscriber arrives after the last one left', async () => {
    const { currentLooks, subscribeLooks } = await loadStore();
    subscribeLooks(vi.fn())();
    const seen: Looks[] = [];
    subscribeLooks(() => {
      seen.push(currentLooks());
    });
    stored.set(LOOKS_KEY, serializeLooks(WOAD));

    target.dispatchEvent(storageEvent(LOOKS_KEY));

    expect(seen).toEqual([WOAD]);
  });

  it('reads a look saved in another tab once and tells every subscriber', async () => {
    const { currentLooks, subscribeLooks } = await loadStore();
    const first = vi.fn();
    const second = vi.fn();
    const seen: Looks[] = [];
    subscribeLooks(() => {
      first();
      seen.push(currentLooks());
    });
    subscribeLooks(() => {
      second();
      seen.push(currentLooks());
    });
    const getItem = vi.spyOn(localStorage, 'getItem');
    stored.set(LOOKS_KEY, serializeLooks(WOAD));

    target.dispatchEvent(storageEvent(LOOKS_KEY));

    expect(getItem).toHaveBeenCalledTimes(1);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
    expect(seen[0]).toEqual(WOAD);
    expect(seen[1]).toBe(seen[0]);
  });

  it('reloads the look when another tab clears storage', async () => {
    stored.set(LOOKS_KEY, serializeLooks(WOAD));
    const { currentLooks, subscribeLooks } = await loadStore();
    expect(currentLooks()).toEqual(WOAD);
    const listener = vi.fn();
    subscribeLooks(listener);
    stored.clear();

    target.dispatchEvent(storageEvent(null));

    expect(listener).toHaveBeenCalledTimes(1);
    expect(currentLooks()).toEqual(DEFAULT_LOOKS);
  });

  it('ignores changes to other keys', async () => {
    const { subscribeLooks } = await loadStore();
    const listener = vi.fn();
    subscribeLooks(listener);

    target.dispatchEvent(storageEvent('gefera.other'));

    expect(listener).not.toHaveBeenCalled();
  });

  it('stops telling a subscriber after it unsubscribes', async () => {
    const { subscribeLooks } = await loadStore();
    const listener = vi.fn();
    subscribeLooks(listener)();

    target.dispatchEvent(storageEvent(LOOKS_KEY));

    expect(listener).not.toHaveBeenCalled();
  });
});
