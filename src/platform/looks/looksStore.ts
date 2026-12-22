import { DEFAULT_LOOKS, parseLooks, serializeLooks, type Looks } from '@/looks/looks';
import { LOOKS_KEY } from './looksScript';

const listeners = new Set<() => void>();
let current: Looks | null = null;

function readStoredLooks(): Looks {
  try {
    return parseLooks(localStorage.getItem(LOOKS_KEY));
  } catch {
    // Storage that cannot be read (blocked or missing) means the default look.
    return { ...DEFAULT_LOOKS };
  }
}

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

function onStorage(event: StorageEvent): void {
  if (event.key === LOOKS_KEY || event.key === null) {
    current = readStoredLooks();
    notify();
  }
}

export function currentLooks(): Looks {
  current ??= readStoredLooks();
  return current;
}

// The new look applies even when saving throws, so it lasts for the session.
export function chooseLooks(looks: Looks): void {
  current = looks;
  notify();
  localStorage.setItem(LOOKS_KEY, serializeLooks(looks));
}

export function subscribeLooks(listener: () => void): () => void {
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
}
