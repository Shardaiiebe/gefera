// How long the landed dice stay before the result replaces them.
export const LANDED_MS = 600;

export interface SequenceDeps<T> {
  // The throw on screen, or null once its result shows.
  show: (thrown: T | null) => void;
  clear: () => void;
  // Runs `run` after `ms` unless the returned cancel runs first.
  after: (ms: number, run: () => void) => () => void;
}

export interface ThrowSequence<T> {
  // Lands the throw before, then shows this one. Without dice, `onLand` runs at once.
  start: (thrown: T | null, onLand: (() => void) | undefined) => void;
  // Once the throw is on screen: `run` throws its dice and resolves true when they were drawn. A rejection reveals.
  play: (thrown: T, run: () => Promise<boolean>) => void;
  // Lands the throw and shows its result at once.
  settle: () => void;
  // Cuts the throw short without landing it, as when its dialog closes.
  stop: () => void;
}

interface Live<T> {
  thrown: T;
  onLand: (() => void) | undefined;
  played: boolean;
  cancel: (() => void) | null;
}

export function throwSequence<T>(deps: SequenceDeps<T>): ThrowSequence<T> {
  let live: Live<T> | null = null;

  function cut(): Live<T> | null {
    const ended = live;
    live = null;
    if (ended !== null) {
      ended.cancel?.();
      deps.clear();
    }
    return ended;
  }

  function land(): void {
    cut()?.onLand?.();
  }

  function reveal(current: Live<T>): void {
    if (live === current) {
      land();
      deps.show(null);
    }
  }

  return {
    start: (thrown, onLand) => {
      land();
      if (thrown === null) {
        onLand?.();
        deps.show(null);
        return;
      }
      live = { thrown, onLand, played: false, cancel: null };
      deps.show(thrown);
    },
    play: (thrown, run) => {
      const current = live;
      if (current === null || current.thrown !== thrown || current.played) {
        return;
      }
      current.played = true;
      void run().then(
        (drawn) => {
          if (live !== current) {
            return;
          }
          if (drawn) {
            current.cancel = deps.after(LANDED_MS, () => {
              reveal(current);
            });
          } else {
            reveal(current);
          }
        },
        () => {
          reveal(current);
        },
      );
    },
    settle: () => {
      land();
      deps.show(null);
    },
    stop: () => {
      cut();
    },
  };
}
