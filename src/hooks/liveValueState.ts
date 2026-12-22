export type LiveValue<T> = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; value: T };

// Tagged with its source, so a new source reads as loading without resetting state.
export interface LiveState<S, T> {
  readonly source: S;
  readonly result: { status: 'failed' } | { status: 'ready'; value: T };
}

export function receivedValue<S, T>(source: S, value: T): LiveState<S, T> {
  return { source, result: { status: 'ready', value } };
}

export function receivedError<S, T>(current: LiveState<S, T> | null, source: S): LiveState<S, T> {
  return current?.source === source ? current : { source, result: { status: 'failed' } };
}

export function liveValueFor<S, T>(state: LiveState<S, T> | null, source: S): LiveValue<T> {
  return state?.source === source ? state.result : { status: 'loading' };
}
