export interface DeviceSwitch {
  // The value before anything is saved, also the one rendered ahead of the browser.
  initial: boolean;
  read: () => boolean;
  // The choice holds for the session even when saving throws.
  choose: (on: boolean) => void;
  subscribe: (listener: () => void) => () => void;
}

export function parseSwitch(raw: string | null, fallback: boolean): boolean {
  return raw === 'true' ? true : raw === 'false' ? false : fallback;
}

// An on or off choice saved in this device's localStorage, not in the backup.
export function deviceSwitch(key: string, fallback: boolean): DeviceSwitch {
  const listeners = new Set<() => void>();
  let current: boolean | null = null;

  function readStored(): boolean {
    try {
      return parseSwitch(localStorage.getItem(key), fallback);
    } catch {
      // Storage that cannot be read (blocked or missing) means the default.
      return fallback;
    }
  }

  function notify(): void {
    for (const listener of listeners) {
      listener();
    }
  }

  function onStorage(event: StorageEvent): void {
    if (event.key === key || event.key === null) {
      current = readStored();
      notify();
    }
  }

  return {
    initial: fallback,
    read: () => {
      current ??= readStored();
      return current;
    },
    choose: (on) => {
      current = on;
      notify();
      localStorage.setItem(key, String(on));
    },
    subscribe: (listener) => {
      if (listeners.size === 0) {
        window.addEventListener('storage', onStorage);
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          window.removeEventListener('storage', onStorage);
        }
      };
    },
  };
}
