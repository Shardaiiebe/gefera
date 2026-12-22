const MARKER_KEY = 'geferaBackToClose';

export interface HistoryMarker {
  id: string;
  order: number;
}

let lastOrder = 0;

// Seeded from the clock so markers opened after a reload still count as newer than the entries left behind.
export function nextMarker(id: string, now: number): HistoryMarker {
  lastOrder = Math.max(now, lastOrder + 1);
  return { id, order: lastOrder };
}

export function markerState(marker: HistoryMarker): { [MARKER_KEY]: HistoryMarker } {
  return { [MARKER_KEY]: marker };
}

function readMarker(state: unknown): HistoryMarker | null {
  if (typeof state !== 'object' || state === null || !(MARKER_KEY in state)) {
    return null;
  }
  const marker: unknown = state[MARKER_KEY];
  if (
    typeof marker !== 'object' ||
    marker === null ||
    !('id' in marker) ||
    typeof marker.id !== 'string' ||
    !('order' in marker) ||
    typeof marker.order !== 'number'
  ) {
    return null;
  }
  return { id: marker.id, order: marker.order };
}

export function isMarkerEntry(state: unknown, id: string): boolean {
  return readMarker(state)?.id === id;
}

export function canOpen(markerId: string | null, closing: boolean): boolean {
  return markerId === null && !closing;
}

export function shouldStepBack(markerId: string | null, currentState: unknown): boolean {
  return markerId !== null && isMarkerEntry(currentState, markerId);
}

export type PopStateOutcome = 'closeSettled' | 'closedByBack' | 'ignored';

// While a close is pending, the next popstate is the one its own history.back() caused.
export function popStateOutcome(marker: HistoryMarker | null, closing: boolean, state: unknown): PopStateOutcome {
  if (closing) {
    return 'closeSettled';
  }
  if (marker === null) {
    return 'ignored';
  }
  const landed = readMarker(state);
  if (landed !== null && landed.order >= marker.order) {
    return 'ignored';
  }
  return 'closedByBack';
}
