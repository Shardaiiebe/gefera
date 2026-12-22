import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { newId } from '@/domain/id';
import { canOpen, type HistoryMarker, markerState, nextMarker, popStateOutcome, shouldStepBack } from './historyMarker';

export interface BackClosable {
  isOpen: boolean;
  open: () => void;
  close: () => Promise<void>;
}

// Opening adds a same-URL history entry, so Back (the Android gesture or the browser button) closes instead of
// leaving. Call open() straight from the click: Chromium skips back over entries added without a user activation.
export function useBackToClose(onBack: () => void): BackClosable {
  const [isOpen, setIsOpen] = useState(false);
  const marker = useRef<HistoryMarker | null>(null);
  const pendingClose = useRef<{ promise: Promise<void>; resolve: () => void } | null>(null);
  const closedByBack = useEffectEvent(onBack);

  useEffect(() => {
    function onPopState(event: PopStateEvent) {
      const outcome = popStateOutcome(marker.current, pendingClose.current !== null, event.state);
      if (outcome === 'closeSettled') {
        const settled = pendingClose.current;
        pendingClose.current = null;
        settled?.resolve();
      } else if (outcome === 'closedByBack') {
        marker.current = null;
        setIsOpen(false);
        closedByBack();
      }
    }
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      pendingClose.current?.resolve();
      pendingClose.current = null;
      // The marker stays set: after a Fast Refresh the component lives on, and the popstate then closes the dialog.
      if (shouldStepBack(marker.current?.id ?? null, window.history.state)) {
        window.history.back();
      }
    };
  }, []);

  function open() {
    if (!canOpen(marker.current?.id ?? null, pendingClose.current !== null)) {
      return;
    }
    const opened = nextMarker(newId(), Date.now());
    window.history.pushState(markerState(opened), '');
    marker.current = opened;
    setIsOpen(true);
  }

  function close(): Promise<void> {
    if (pendingClose.current !== null) {
      return pendingClose.current.promise;
    }
    const id = marker.current?.id ?? null;
    marker.current = null;
    setIsOpen(false);
    if (!shouldStepBack(id, window.history.state)) {
      return Promise.resolve();
    }
    let resolve = () => {};
    const promise = new Promise<void>((settle) => {
      resolve = settle;
    });
    pendingClose.current = { promise, resolve };
    window.history.back();
    return promise;
  }

  return { isOpen, open, close };
}
