import { liveQuery } from 'dexie';
import { db } from './db';
import type { Subscribable } from './subscribable';

// The querier opens the database itself: liveQuery swallows DatabaseClosedError and never runs without IndexedDB.
export function live<T>(querier: () => Promise<T>): Subscribable<T> {
  if (typeof indexedDB === 'undefined') {
    return missingIndexedDb();
  }
  return liveQuery(async () => {
    await db.open();
    return querier();
  });
}

function missingIndexedDb(): Subscribable<never> {
  return {
    subscribe: (observer) => {
      let active = true;
      queueMicrotask(() => {
        if (active) {
          observer.error(new Error('IndexedDB is not available.'));
        }
      });
      return {
        unsubscribe: () => {
          active = false;
        },
      };
    },
  };
}
