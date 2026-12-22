export interface Subscribable<T> {
  subscribe(observer: { next: (value: T) => void; error: (error: unknown) => void }): { unsubscribe: () => void };
}

export function distinctByValue<T>(source: Subscribable<T>): Subscribable<T> {
  return {
    subscribe: (observer) => {
      let last: string | null = null;
      return source.subscribe({
        next: (value) => {
          const json = JSON.stringify(value);
          if (json !== last) {
            last = json;
            observer.next(value);
          }
        },
        error: (error) => {
          observer.error(error);
        },
      });
    },
  };
}
