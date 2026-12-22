const KEY = 'gefera.lastCharacter';

const listeners = new Set<() => void>();

export function parseLastCharacter(raw: string | null): string | null {
  return raw === null || raw === '' ? null : raw;
}

export function readLastCharacter(): string | null {
  try {
    return parseLastCharacter(localStorage.getItem(KEY));
  } catch {
    // Storage that cannot be read (blocked or missing) means no character is remembered.
    return null;
  }
}

export function rememberLastCharacter(id: string): void {
  localStorage.setItem(KEY, id);
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeLastCharacter(listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY || event.key === null) {
      listener();
    }
  };
  listeners.add(listener);
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}
