import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

async function loadRequest(): Promise<() => Promise<void>> {
  vi.resetModules();
  return (await import('./persist')).requestPersistentStorage;
}

beforeEach(() => {
  vi.unstubAllGlobals();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('requestPersistentStorage', () => {
  it('asks the browser once per page load', async () => {
    const persist = vi.fn().mockResolvedValue(true);
    vi.stubGlobal('navigator', { storage: { persist } });
    const request = await loadRequest();

    await request();
    await request();

    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('stays silent without navigator.storage', async () => {
    vi.stubGlobal('navigator', {});
    const request = await loadRequest();

    await expect(request()).resolves.toBeUndefined();
  });

  it('stays silent without persist', async () => {
    vi.stubGlobal('navigator', { storage: {} });
    const request = await loadRequest();

    await expect(request()).resolves.toBeUndefined();
  });

  it('stays silent when the browser declines', async () => {
    const persist = vi.fn().mockResolvedValue(false);
    vi.stubGlobal('navigator', { storage: { persist } });
    const request = await loadRequest();

    await expect(request()).resolves.toBeUndefined();
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('passes on a rejection', async () => {
    const failure = new Error('Denied');
    vi.stubGlobal('navigator', { storage: { persist: vi.fn().mockRejectedValue(failure) } });
    const request = await loadRequest();

    await expect(request()).rejects.toBe(failure);
  });
});
