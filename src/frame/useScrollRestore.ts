import { useEffect, type RefObject } from 'react';
import { hasTitleBar } from '@/platform/window/windowsApp';
import {
  createScrollMemory,
  noteEntryChange,
  noteInput,
  noteRestored,
  noteScroll,
  reachedTarget,
} from './scrollMemory';

const CHASE_TIMEOUT_MS = 1000;
const USER_SCROLL_EVENTS = ['wheel', 'pointerdown', 'keydown'] as const;

// Back and Forward render the page's short loading state first, so the browser's own restore lands at the top.
export function useScrollRestore(contentRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const content = contentRef.current;
    if (content === null || !('navigation' in window)) {
      return;
    }
    const navigation = window.navigation;
    // In title-bar mode <body> scrolls between the bars, and its scroll events don't reach window.
    const titleBar = hasTitleBar();
    const scroller = titleBar ? document.body : (document.scrollingElement ?? document.documentElement);
    const scrollEvents: EventTarget = titleBar ? document.body : window;
    const memory = createScrollMemory();
    const browserRestoration = window.history.scrollRestoration;
    let stopChase = () => {};

    const chase = (target: number) => {
      let frame = 0;
      let timeout = 0;
      const pause = () => {
        cancelAnimationFrame(frame);
        window.clearTimeout(timeout);
      };
      const apply = () => {
        scroller.scrollTop = target;
        if (reachedTarget(scroller.scrollTop, target)) {
          stop();
          noteRestored(memory);
        } else {
          frame = requestAnimationFrame(apply);
        }
      };
      const restart = () => {
        pause();
        // The cap only rests the loop: a slow page may still come, so the restore stays pending until it does.
        timeout = window.setTimeout(() => {
          cancelAnimationFrame(frame);
        }, CHASE_TIMEOUT_MS);
        apply();
      };
      // A page that loads inside its own <main>, like Home, only changes the content's size.
      const resizes = new ResizeObserver(restart);
      // Next renders the loading state and then the restored page, each replacing the content's children.
      const swaps = new MutationObserver(() => {
        // Observing starts at the swap: its first report would otherwise apply the target to the old page.
        resizes.observe(content);
        restart();
      });
      const onInput = () => {
        stop();
        noteInput(memory);
      };
      const stop = () => {
        pause();
        swaps.disconnect();
        resizes.disconnect();
        for (const type of USER_SCROLL_EVENTS) {
          window.removeEventListener(type, onInput);
        }
        stopChase = () => {};
      };
      swaps.observe(content, { childList: true });
      for (const type of USER_SCROLL_EVENTS) {
        window.addEventListener(type, onInput, { passive: true });
      }
      stopChase = stop;
    };

    function onScroll() {
      const entry = navigation.currentEntry;
      if (entry !== null) {
        noteScroll(memory, entry.key, scroller.scrollTop, scroller.scrollHeight > scroller.clientHeight);
      }
    }

    function onEntryChange(event: NavigationCurrentEntryChangeEvent) {
      const outcome = noteEntryChange(
        memory,
        event.navigationType,
        event.from,
        navigation.currentEntry,
        scroller.scrollTop,
      );
      if (outcome.action !== 'keep') {
        stopChase();
      }
      if (outcome.action === 'restore' && memory.phase !== null) {
        chase(memory.phase.target);
      }
    }

    window.history.scrollRestoration = 'manual';
    scrollEvents.addEventListener('scroll', onScroll, { passive: true });
    navigation.addEventListener('currententrychange', onEntryChange);
    return () => {
      stopChase();
      scrollEvents.removeEventListener('scroll', onScroll);
      navigation.removeEventListener('currententrychange', onEntryChange);
      window.history.scrollRestoration = browserRestoration;
    };
  }, [contentRef]);
}
