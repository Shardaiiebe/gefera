'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ErrorMessages } from './ErrorMessages';
import { ReportErrorContext } from './reportErrorContext';
import { toReportableError, type ErrorMessageKey, type ReportedError } from './toReportableError';

export function ErrorProvider({ children }: { children: ReactNode }) {
  const [errors, setErrors] = useState<readonly ReportedError[]>([]);
  const nextId = useRef(0);

  const report = useCallback((error: unknown, messageKey?: ErrorMessageKey) => {
    const id = nextId.current++;
    setErrors((current) => [...current, { id, ...toReportableError(error, messageKey) }]);
  }, []);

  const dismiss = useCallback((id: number) => {
    setErrors((current) => current.filter((error) => error.id !== id));
  }, []);

  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      // `error` is null for errors from cross-origin scripts, which only carry a message.
      report(event.error ?? event.message);
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      report(event.reason);
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, [report]);

  return (
    <ReportErrorContext value={report}>
      {children}
      <ErrorMessages errors={errors} onDismiss={dismiss} />
    </ReportErrorContext>
  );
}
