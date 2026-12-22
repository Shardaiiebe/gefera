import { describe, expect, it } from 'vitest';
import { distinctByValue, type Subscribable } from './subscribable';

function manual<T>(): { source: Subscribable<T>; emit: (value: T) => void; fail: (error: unknown) => void } {
  const observers: { next: (value: T) => void; error: (error: unknown) => void }[] = [];
  return {
    source: {
      subscribe: (observer) => {
        observers.push(observer);
        return { unsubscribe: () => undefined };
      },
    },
    emit: (value) => {
      observers.forEach((observer) => {
        observer.next(value);
      });
    },
    fail: (error) => {
      observers.forEach((observer) => {
        observer.error(error);
      });
    },
  };
}

describe('distinctByValue', () => {
  it('passes a value on only when it differs from the last one by value', () => {
    const { source, emit } = manual<{ id: string }[]>();
    const seen: { id: string }[][] = [];
    distinctByValue(source).subscribe({ next: (value) => seen.push(value), error: () => undefined });
    emit([{ id: 'a' }]);
    emit([{ id: 'a' }]);
    emit([{ id: 'a' }, { id: 'b' }]);
    expect(seen).toEqual([[{ id: 'a' }], [{ id: 'a' }, { id: 'b' }]]);
  });

  it('passes errors on', () => {
    const { source, fail } = manual<number>();
    const errors: unknown[] = [];
    distinctByValue(source).subscribe({ next: () => undefined, error: (error) => errors.push(error) });
    fail('broken');
    expect(errors).toEqual(['broken']);
  });
});
