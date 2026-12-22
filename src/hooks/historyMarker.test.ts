import { describe, expect, it, vi } from 'vitest';
import { canOpen, isMarkerEntry, markerState, nextMarker, popStateOutcome, shouldStepBack } from './historyMarker';

const routerEntry = { __NA: true, __PRIVATE_NEXTJS_INTERNALS_TREE: {} };

const older = { id: 'older', order: 10 };
const own = { id: 'own', order: 20 };
const newer = { id: 'newer', order: 30 };

describe('nextMarker', () => {
  it('follows the clock', () => {
    const marker = nextMarker('a', 5_000_000);
    expect(marker).toEqual({ id: 'a', order: 5_000_000 });
  });

  it('keeps rising when the clock stands still or goes back', () => {
    const first = nextMarker('a', 6_000_000);
    const second = nextMarker('b', 6_000_000);
    const third = nextMarker('c', 1);
    expect(second.order).toBeGreaterThan(first.order);
    expect(third.order).toBeGreaterThan(second.order);
  });
});

describe('markerState', () => {
  it('holds only the marker, so the router never mistakes it for its own entry', () => {
    const state = markerState({ id: 'a', order: 1 });
    expect(Object.keys(state)).toHaveLength(1);
    expect(state).not.toHaveProperty('__NA');
    expect(state).not.toHaveProperty('_N');
  });

  it('is recognised as the entry for the same id', () => {
    expect(isMarkerEntry(markerState({ id: 'a', order: 1 }), 'a')).toBe(true);
  });
});

describe('isMarkerEntry', () => {
  it('rejects the marker of another id', () => {
    expect(isMarkerEntry(markerState({ id: 'b', order: 1 }), 'a')).toBe(false);
  });

  it('still recognises the marker after the router copies its own fields in', () => {
    expect(isMarkerEntry({ ...markerState({ id: 'a', order: 1 }), ...routerEntry }, 'a')).toBe(true);
  });

  it('rejects a router entry without the marker', () => {
    expect(isMarkerEntry(routerEntry, 'a')).toBe(false);
  });

  it.each([null, undefined, 'a', 1, true])('rejects the non-object state %s', (state) => {
    expect(isMarkerEntry(state, 'a')).toBe(false);
  });

  it.each([{ geferaBackToClose: 'a' }, { geferaBackToClose: { id: 'a' } }, { geferaBackToClose: null }])(
    'rejects the malformed marker %o',
    (state) => {
      expect(isMarkerEntry(state, 'a')).toBe(false);
    },
  );
});

describe('canOpen', () => {
  it('opens when nothing is open or closing', () => {
    expect(canOpen(null, false)).toBe(true);
  });

  it('ignores a second open', () => {
    expect(canOpen('a', false)).toBe(false);
  });

  it('ignores an open while a close is still stepping back', () => {
    expect(canOpen(null, true)).toBe(false);
  });
});

describe('shouldStepBack', () => {
  it('steps back when the marker is the current entry', () => {
    expect(shouldStepBack('a', { ...markerState({ id: 'a', order: 1 }), ...routerEntry })).toBe(true);
  });

  it('does not step back when nothing is open', () => {
    expect(shouldStepBack(null, markerState({ id: 'a', order: 1 }))).toBe(false);
  });

  it('does not step back when another entry is current', () => {
    expect(shouldStepBack('a', routerEntry)).toBe(false);
    expect(shouldStepBack('a', markerState({ id: 'b', order: 1 }))).toBe(false);
  });
});

describe('popStateOutcome', () => {
  it('settles a pending close on the next popstate', () => {
    expect(popStateOutcome(null, true, routerEntry)).toBe('closeSettled');
  });

  it('closes an open dialog when Back leaves its marker for a router entry', () => {
    expect(popStateOutcome(own, false, routerEntry)).toBe('closedByBack');
  });

  it('closes an open dialog when Back lands on an older marker', () => {
    expect(popStateOutcome(own, false, markerState(older))).toBe('closedByBack');
  });

  it('ignores a popstate that lands on a newer marker, as when a dialog above it closes', () => {
    expect(popStateOutcome(own, false, markerState(newer))).toBe('ignored');
  });

  it('ignores a popstate that lands on its own marker', () => {
    expect(popStateOutcome(own, false, markerState(own))).toBe('ignored');
  });

  it('closes a dialog opened after a reload when Back lands on a marker from before it', async () => {
    const fromBeforeReload = markerState({ id: 'stale', order: 1_000 });
    vi.resetModules();
    const reloaded = await import('./historyMarker');
    const opened = reloaded.nextMarker('fresh', 2_000);
    expect(reloaded.popStateOutcome(opened, false, fromBeforeReload)).toBe('closedByBack');
  });

  it('still reads the order after the router copies its own fields in', () => {
    expect(popStateOutcome(own, false, { ...markerState(newer), ...routerEntry })).toBe('ignored');
    expect(popStateOutcome(own, false, { ...markerState(older), ...routerEntry })).toBe('closedByBack');
  });

  it('ignores a popstate while nothing is open', () => {
    expect(popStateOutcome(null, false, routerEntry)).toBe('ignored');
  });
});
