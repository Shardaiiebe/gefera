import { useEffect, useEffectEvent, useState } from 'react';
import type { ErrorMessageKey } from '@/errors/toReportableError';
import { useReportError } from '@/errors/useReportError';
import { liveValueFor, receivedError, receivedValue, type LiveState, type LiveValue } from './liveValueState';

export interface LoadProblem {
  error: unknown;
  messageKey: ErrorMessageKey;
}

// Loads once per key, for data that is read when a screen opens rather than watched.
export function useLoaded<T>(
  key: string,
  load: () => Promise<T>,
  problemOf?: (value: T) => LoadProblem | null,
): LiveValue<T> {
  const report = useReportError();
  const [latest, setLatest] = useState<LiveState<string, T> | null>(null);
  const run = useEffectEvent(load);
  const findProblem = useEffectEvent((value: T) => problemOf?.(value) ?? null);

  useEffect(() => {
    let active = true;
    run().then(
      (value) => {
        if (active) {
          const problem = findProblem(value);
          if (problem !== null) {
            report(problem.error, problem.messageKey);
          }
          setLatest(receivedValue(key, value));
        }
      },
      (error: unknown) => {
        if (active) {
          report(error);
          setLatest((current) => receivedError(current, key));
        }
      },
    );
    return () => {
      active = false;
    };
  }, [key, report]);

  return liveValueFor(latest, key);
}
