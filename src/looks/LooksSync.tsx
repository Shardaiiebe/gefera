'use client';

import { useEffect, useLayoutEffect } from 'react';
import { useReportError } from '@/errors/useReportError';
import { currentLooks, subscribeLooks } from '@/platform/looks/looksStore';
import { showThemeInSystemBars } from '@/platform/looks/systemBars';
import { applyLooks, type ThemeChoice } from './looks';

export function LooksSync() {
  const report = useReportError();

  useLayoutEffect(() => {
    // React clears attributes on <html> when global-error mounts, so the pre-paint look is set again here.
    const apply = () => {
      applyLooks(document.documentElement, currentLooks());
    };
    apply();
    return subscribeLooks(apply);
  }, []);

  useEffect(() => {
    let active = true;
    let reported = false;
    let shown: ThemeChoice | null = null;
    const sync = () => {
      const { theme } = currentLooks();
      if (theme === shown) {
        return;
      }
      shown = theme;
      showThemeInSystemBars(theme).catch((error: unknown) => {
        if (active && !reported) {
          reported = true;
          report(error);
        }
      });
    };
    sync();
    const unsubscribe = subscribeLooks(sync);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [report]);

  return null;
}
