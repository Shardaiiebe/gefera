'use client';

import { useEffect } from 'react';
import { useReportError } from '@/errors/useReportError';
import { requestPersistentStorage } from '@/platform/storage/persist';
import { registerServiceWorker } from '@/platform/webApp/serviceWorker';

export function PersistStorage() {
  const report = useReportError();

  useEffect(() => {
    // The request is shared per page load, so only the latest effect reports, once even under Strict Mode.
    let active = true;
    requestPersistentStorage().catch((error: unknown) => {
      if (active) {
        report(error);
      }
    });
    registerServiceWorker().catch((error: unknown) => {
      if (active) {
        report(error, 'errors.offlineNotReady');
      }
    });
    return () => {
      active = false;
    };
  }, [report]);

  return null;
}
