import { describe, expect, it } from 'vitest';
import { liveValueFor, receivedError, receivedValue } from './liveValueState';

const source = { name: 'current' };
const oldSource = { name: 'old' };

describe('liveValueFor', () => {
  it('is loading before anything arrives', () => {
    expect(liveValueFor(null, source)).toEqual({ status: 'loading' });
  });

  it('is ready with the latest value', () => {
    expect(liveValueFor(receivedValue(source, 2), source)).toEqual({ status: 'ready', value: 2 });
  });

  it('is loading while the state still belongs to an old source', () => {
    expect(liveValueFor(receivedValue(oldSource, 1), source)).toEqual({ status: 'loading' });
  });
});

describe('receivedError', () => {
  it('fails when no value arrived yet', () => {
    expect(liveValueFor(receivedError(null, source), source)).toEqual({ status: 'failed' });
  });

  it('keeps the last value of the same source', () => {
    const state = receivedValue(source, 3);
    expect(receivedError(state, source)).toBe(state);
  });

  it('fails when the last value came from an old source', () => {
    expect(liveValueFor(receivedError(receivedValue(oldSource, 1), source), source)).toEqual({ status: 'failed' });
  });
});

describe('receivedValue', () => {
  it('replaces an earlier failure', () => {
    expect(receivedError(null, source).result).toEqual({ status: 'failed' });
    expect(liveValueFor(receivedValue(source, 4), source)).toEqual({ status: 'ready', value: 4 });
  });
});
