import { useEffect, useState } from 'react';
import { useReportError } from '@/errors/useReportError';
import type { Subscribable } from '@/platform/storage/subscribable';
import { liveValueFor, receivedError, receivedValue, type LiveState, type LiveValue } from './liveValueState';

export function useLiveValue<T>(source: Subscribable<T>): LiveValue<T> {
  const report = useReportError();
  const [latest, setLatest] = useState<LiveState<Subscribable<T>, T> | null>(null);

  useEffect(() => {
    const subscription = source.subscribe({
      next: (value) => {
        setLatest(receivedValue(source, value));
      },
      error: (error) => {
        report(error);
        setLatest((current) => receivedError(current, source));
      },
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [source, report]);

  return liveValueFor(latest, source);
}
