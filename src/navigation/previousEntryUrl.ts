// Null without the Navigation API: the previous entry is unknown then.
export function previousEntryUrl(): string | null {
  if (!('navigation' in window)) {
    return null;
  }
  const current = window.navigation.currentEntry;
  if (current === null) {
    return null;
  }
  return window.navigation.entries()[current.index - 1]?.url ?? null;
}
