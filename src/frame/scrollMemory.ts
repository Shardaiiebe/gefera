const SCROLL_MEMORY_LIMIT = 100;

// Keys stay in insertion order with the latest write last, so the first key is the stalest one.
export function rememberScroll(positions: Map<string, number>, key: string, top: number, limit: number): void {
  positions.delete(key);
  positions.set(key, top);
  for (const stale of positions.keys()) {
    if (positions.size <= limit) {
      return;
    }
    positions.delete(stale);
  }
}

function samePage(a: string, b: string): boolean {
  const first = new URL(a);
  const second = new URL(b);
  return first.origin === second.origin && first.pathname === second.pathname && first.search === second.search;
}

export type EntryChangeOutcome = { action: 'restore'; target: number } | { action: 'keep' } | { action: 'stop' };

// Next replaces the restored entry right after a traversal, so a same-page replace keeps a pending restore.
// A traversal within one page, such as closing a dialog, leaves its scroll alone.
export function entryChangeOutcome(
  navigationType: NavigationType | null,
  fromUrl: string | null,
  toUrl: string | null,
  saved: number | undefined,
): EntryChangeOutcome {
  const onePage = fromUrl !== null && toUrl !== null && samePage(fromUrl, toUrl);
  if (navigationType === 'traverse') {
    return onePage ? { action: 'stop' } : { action: 'restore', target: saved ?? 0 };
  }
  return onePage && navigationType !== 'push' && navigationType !== 'reload' ? { action: 'keep' } : { action: 'stop' };
}

// Until its restore ends, an entry shows the loading state, whose offset is not the user's. User input stops
// the chase but holds the target until the user scrolls that entry.
export type RestorePhase = { kind: 'pending' | 'held'; key: string; target: number } | null;

export type ScrollMemory = { positions: Map<string, number>; phase: RestorePhase };

export type Entry = { key: string; url: string | null };

export function createScrollMemory(): ScrollMemory {
  return { positions: new Map(), phase: null };
}

function record(memory: ScrollMemory, key: string, scrollTop: number): void {
  const { phase } = memory;
  const top = phase !== null && phase.key === key ? phase.target : scrollTop;
  rememberScroll(memory.positions, key, top, SCROLL_MEMORY_LIMIT);
}

// A page too short to scroll only fires a scroll event when the loading state clamps the offset to 0.
export function noteScroll(memory: ScrollMemory, key: string, scrollTop: number, scrollable: boolean): void {
  if (scrollable && memory.phase?.kind === 'held' && memory.phase.key === key) {
    memory.phase = null;
  }
  record(memory, key, scrollTop);
}

export function noteInput(memory: ScrollMemory): void {
  if (memory.phase?.kind === 'pending') {
    memory.phase = { ...memory.phase, kind: 'held' };
  }
}

export function noteRestored(memory: ScrollMemory): void {
  memory.phase = null;
}

export function noteEntryChange(
  memory: ScrollMemory,
  navigationType: NavigationType | null,
  from: Entry,
  to: Entry | null,
  scrollTop: number,
): EntryChangeOutcome {
  if (navigationType === 'traverse') {
    record(memory, from.key, scrollTop);
  }
  const saved = to === null ? undefined : memory.positions.get(to.key);
  const outcome = entryChangeOutcome(navigationType, from.url, to?.url ?? null, saved);
  if (outcome.action !== 'keep') {
    memory.phase =
      outcome.action === 'restore' && to !== null ? { kind: 'pending', key: to.key, target: outcome.target } : null;
  }
  return outcome;
}

export function reachedTarget(scrollTop: number, target: number): boolean {
  return Math.abs(scrollTop - target) < 1;
}
