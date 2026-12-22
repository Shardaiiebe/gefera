export interface StageTray {
  // False without WebGL2.
  readonly supported: boolean;
  clear: () => void;
}

export interface StageDeps<T extends StageTray, E> {
  load: () => Promise<T>;
  // Resolves once the dice have landed: true when they were drawn. At `volume` 0 they make no sound.
  play: (tray: T, event: E, volume: number) => Promise<boolean>;
  // The "Throw dice" setting.
  enabled: () => boolean;
  // The "Sound and vibration" setting.
  feel: () => boolean;
  // Starts the sound. Browsers allow that only inside a tap.
  wakeSound: () => void;
  // Holds the sound until the next wakeSound.
  sleepSound: () => void;
  // Runs `listener` whenever "Sound and vibration" changes.
  watchFeel: (listener: () => void) => void;
  buzz: (ms: number) => void;
  reducedMotion: () => boolean;
  webgl2: () => boolean;
  // Runs `run` after `ms` unless the returned cancel runs first.
  after: (ms: number, run: () => void) => () => void;
}

export interface Stage<E> {
  // The one place that decides whether dice are thrown at all.
  throws: () => boolean;
  // Call inside the tap that throws, so the dice can make a sound.
  wake: () => void;
  // Resolves once the dice have landed: true when they were drawn, false when the result shows without them.
  // `onDraw` runs as the dice start to be drawn.
  play: (event: E, report: (error: unknown) => void, onDraw: () => void) => Promise<boolean>;
  // Cuts the throw short. A throw still waiting for the tray never starts.
  clear: () => void;
}

// How long a throw waits for the tray to load before its result shows without dice. Loading goes on for the next roll.
export const START_MS = 5000;

// The volume of the dice hitting the table, 0 to 1.
export const DICE_VOLUME = 0.6;

export const BUZZ_MS = 30;

export interface Landing {
  feel: boolean;
  drawn: boolean;
  // Settled by a tap, or ended by Roll again or Close.
  cutShort: boolean;
}

// The sound plays while the dice hit the table. The buzz comes once they rest by themselves.
export function buzzesOnLanding({ feel, drawn, cutShort }: Landing): boolean {
  return feel && drawn && !cutShort;
}

// The tray loads once, on the first throw. After a failure the dice stay off for the session.
export function createStage<T extends StageTray, E>(deps: StageDeps<T, E>): Stage<E> {
  let off = false;
  let loading: Promise<T> | null = null;
  let tray: T | null = null;
  let generation = 0;
  let watchingFeel = false;

  const throws = () => !off && deps.enabled() && deps.webgl2() && !deps.reducedMotion();

  function fail(error: unknown, report: (error: unknown) => void): void {
    if (!off) {
      off = true;
      report(error);
    }
  }

  function ready(report: (error: unknown) => void): Promise<T | null> {
    if (tray !== null) {
      return Promise.resolve(tray);
    }
    loading ??= deps.load().then((loaded) => {
      tray = loaded;
      off ||= !loaded.supported;
      return loaded;
    });
    const loaded = loading.catch((error: unknown) => {
      fail(error, report);
      return null;
    });
    return new Promise((resolve) => {
      const cancel = deps.after(START_MS, () => {
        resolve(null);
      });
      void loaded.then((value) => {
        cancel();
        resolve(value);
      });
    });
  }

  return {
    throws,
    wake: () => {
      if (throws() && deps.feel()) {
        deps.wakeSound();
        if (!watchingFeel) {
          watchingFeel = true;
          deps.watchFeel(() => {
            if (!deps.feel()) {
              deps.sleepSound();
            }
          });
        }
      }
    },
    play: async (event, report, onDraw) => {
      if (!throws()) {
        return false;
      }
      const started = generation;
      const loaded = await ready(report);
      if (loaded === null || off || started !== generation) {
        return false;
      }
      onDraw();
      const feel = deps.feel();
      let drawn: boolean;
      try {
        drawn = await deps.play(loaded, event, feel ? DICE_VOLUME : 0);
      } catch (error) {
        fail(error, report);
        return false;
      }
      if (buzzesOnLanding({ feel, drawn, cutShort: started !== generation })) {
        deps.buzz(BUZZ_MS);
      }
      return drawn;
    },
    clear: () => {
      generation += 1;
      tray?.clear();
    },
  };
}
