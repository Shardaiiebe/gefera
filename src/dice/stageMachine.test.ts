import { describe, expect, it, vi } from 'vitest';
import { BUZZ_MS, buzzesOnLanding, createStage, DICE_VOLUME, START_MS, type StageTray } from './stageMachine';

interface FakeTray extends StageTray {
  played: string[];
}

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  let reject: (error: unknown) => void = () => undefined;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

const trayOf = (supported = true): FakeTray => ({ supported, clear: vi.fn(), played: [] });

function setup({ reducedMotion = false, webgl2 = true, enabled = true, feel = false } = {}) {
  const load = deferred<FakeTray>();
  const timers: { ms: number; run: () => void; cancelled: boolean }[] = [];
  const settings = { enabled, feel };
  const feelListeners: (() => void)[] = [];
  const chooseFeel = (on: boolean) => {
    settings.feel = on;
    for (const listener of feelListeners) {
      listener();
    }
  };
  const deps = {
    load: vi.fn(() => load.promise),
    play: vi.fn((tray: FakeTray, event: string) => {
      tray.played.push(event);
      return Promise.resolve(true);
    }),
    enabled: () => settings.enabled,
    feel: () => settings.feel,
    wakeSound: vi.fn(),
    sleepSound: vi.fn(),
    watchFeel: vi.fn((listener: () => void) => {
      feelListeners.push(listener);
    }),
    buzz: vi.fn(),
    reducedMotion: () => reducedMotion,
    webgl2: () => webgl2,
    after: (ms: number, run: () => void) => {
      const timer = { ms, run, cancelled: false };
      timers.push(timer);
      return () => {
        timer.cancelled = true;
      };
    },
  };
  const report = vi.fn();
  const stage = createStage(deps);
  const drawn: string[] = [];
  const play = (event: string) =>
    stage.play(event, report, () => {
      drawn.push(event);
    });
  // Ends the first throw's wait for the tray.
  const timeOut = () => {
    timers[0]?.run();
  };
  return { stage, play, deps, load, timers, timeOut, report, drawn, settings, chooseFeel };
}

describe('createStage', () => {
  it('loads the tray once and plays each throw on it', async () => {
    const { play, deps, load, report, drawn } = setup();
    const tray = trayOf();
    const first = play('a');
    load.resolve(tray);
    await expect(first).resolves.toBe(true);
    await expect(play('b')).resolves.toBe(true);
    expect(deps.load).toHaveBeenCalledTimes(1);
    expect(tray.played).toEqual(['a', 'b']);
    expect(drawn).toEqual(['a', 'b']);
    expect(report).not.toHaveBeenCalled();
  });

  it('cancels the wait of every throw made while loading once the tray is there', async () => {
    const { stage, play, load, timers } = setup();
    const first = play('a');
    stage.clear();
    const second = play('b');
    load.resolve(trayOf());
    await expect(first).resolves.toBe(false);
    await expect(second).resolves.toBe(true);
    expect(timers.map((timer) => timer.cancelled)).toEqual([true, true]);
    await expect(play('c')).resolves.toBe(true);
    expect(timers).toHaveLength(2);
  });

  it('reports a failed first load once and stays off', async () => {
    const { stage, play, deps, load, report, drawn } = setup();
    const first = play('a');
    const second = play('b');
    const error = new Error('chunk');
    load.reject(error);
    await expect(first).resolves.toBe(false);
    await expect(second).resolves.toBe(false);
    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith(error);
    expect(stage.throws()).toBe(false);
    await expect(play('c')).resolves.toBe(false);
    expect(deps.load).toHaveBeenCalledTimes(1);
    expect(deps.play).not.toHaveBeenCalled();
    expect(drawn).toEqual([]);
  });

  it('reports a failed throw once and stays off', async () => {
    const { stage, play, deps, load, report } = setup();
    deps.play.mockRejectedValue(new Error('shader'));
    const first = play('a');
    load.resolve(trayOf());
    await expect(first).resolves.toBe(false);
    expect(report).toHaveBeenCalledTimes(1);
    expect(stage.throws()).toBe(false);
  });

  it('plays only the newest of the throws made while loading', async () => {
    const { stage, play, deps, load, drawn } = setup();
    const tray = trayOf();
    const first = play('a');
    stage.clear();
    const second = play('b');
    load.resolve(tray);
    await expect(first).resolves.toBe(false);
    await expect(second).resolves.toBe(true);
    expect(deps.load).toHaveBeenCalledTimes(1);
    expect(tray.played).toEqual(['b']);
    expect(drawn).toEqual(['b']);
  });

  it('never starts a throw cut short while loading', async () => {
    const { stage, play, load } = setup();
    const tray = trayOf();
    const first = play('a');
    stage.clear();
    load.resolve(tray);
    await expect(first).resolves.toBe(false);
    expect(tray.played).toEqual([]);
  });

  it(`shows the result without dice when loading takes over ${String(START_MS)} ms, and keeps loading`, async () => {
    const { play, deps, load, timers, timeOut, drawn } = setup();
    const tray = trayOf();
    const first = play('a');
    expect(timers.map((timer) => timer.ms)).toEqual([START_MS]);
    timeOut();
    await expect(first).resolves.toBe(false);
    load.resolve(tray);
    await expect(play('b')).resolves.toBe(true);
    expect(deps.load).toHaveBeenCalledTimes(1);
    expect(tray.played).toEqual(['b']);
    expect(drawn).toEqual(['b']);
  });

  it('reports a load that fails after the throw stopped waiting for it', async () => {
    const { stage, play, load, timeOut, report } = setup();
    const first = play('a');
    timeOut();
    await expect(first).resolves.toBe(false);
    load.reject(new Error('chunk'));
    await vi.waitFor(() => {
      expect(report).toHaveBeenCalledTimes(1);
    });
    expect(stage.throws()).toBe(false);
  });

  it('stays off without a report when the tray has no WebGL2', async () => {
    const { stage, play, deps, load, report } = setup();
    const first = play('a');
    load.resolve(trayOf(false));
    await expect(first).resolves.toBe(false);
    expect(stage.throws()).toBe(false);
    await expect(play('b')).resolves.toBe(false);
    expect(deps.play).not.toHaveBeenCalled();
    expect(report).not.toHaveBeenCalled();
  });

  it.each([
    ['with Throw dice off', { enabled: false }],
    ['with reduced motion', { reducedMotion: true }],
    ['without WebGL2', { webgl2: false }],
  ])('throws nothing and loads nothing %s', async (_, options) => {
    const { stage, play, deps, timers } = setup(options);
    expect(stage.throws()).toBe(false);
    await expect(play('a')).resolves.toBe(false);
    expect(deps.load).not.toHaveBeenCalled();
    expect(deps.play).not.toHaveBeenCalled();
    expect(timers).toEqual([]);
  });

  it('follows Throw dice as it changes, with the tray already loaded', async () => {
    const { stage, play, deps, load, settings } = setup();
    const first = play('a');
    load.resolve(trayOf());
    await expect(first).resolves.toBe(true);

    settings.enabled = false;
    expect(stage.throws()).toBe(false);
    await expect(play('b')).resolves.toBe(false);

    settings.enabled = true;
    expect(stage.throws()).toBe(true);
    await expect(play('c')).resolves.toBe(true);
    expect(deps.play.mock.calls.map(([, event]) => event)).toEqual(['a', 'c']);
  });
});

describe('sound and vibration', () => {
  it('stay silent and still while the switch is off', async () => {
    const { stage, play, deps, load } = setup();
    const tray = trayOf();
    stage.wake();
    const first = play('a');
    load.resolve(tray);
    await expect(first).resolves.toBe(true);
    expect(deps.wakeSound).not.toHaveBeenCalled();
    expect(deps.play).toHaveBeenCalledWith(tray, 'a', 0);
    expect(deps.buzz).not.toHaveBeenCalled();
  });

  it('wake the sound in the tap, play it with the dice and buzz once they land', async () => {
    const { stage, play, deps, load } = setup({ feel: true });
    const tray = trayOf();
    stage.wake();
    const first = play('a');
    load.resolve(tray);
    await expect(first).resolves.toBe(true);
    expect(deps.wakeSound).toHaveBeenCalledTimes(1);
    expect(deps.play).toHaveBeenCalledWith(tray, 'a', DICE_VOLUME);
    expect(deps.buzz).toHaveBeenCalledTimes(1);
    expect(deps.buzz).toHaveBeenCalledWith(BUZZ_MS);
  });

  it.each([
    ['with Throw dice off', { enabled: false }],
    ['with reduced motion', { reducedMotion: true }],
    ['without WebGL2', { webgl2: false }],
  ])('do nothing when no dice are thrown %s', async (_, options) => {
    const { stage, play, deps } = setup({ feel: true, ...options });
    stage.wake();
    await expect(play('a')).resolves.toBe(false);
    expect(deps.wakeSound).not.toHaveBeenCalled();
    expect(deps.buzz).not.toHaveBeenCalled();
  });

  it('skip the buzz when the throw is cut short before the dice rest', async () => {
    const { stage, play, deps, load } = setup({ feel: true });
    const landing = deferred<boolean>();
    deps.play.mockReturnValueOnce(landing.promise);
    const first = play('a');
    load.resolve(trayOf());
    await vi.waitFor(() => {
      expect(deps.play).toHaveBeenCalledTimes(1);
    });
    stage.clear();
    landing.resolve(true);
    await expect(first).resolves.toBe(true);
    expect(deps.buzz).not.toHaveBeenCalled();
  });

  it('skip the buzz when the dice were not drawn', async () => {
    const { play, deps, load } = setup({ feel: true });
    deps.play.mockResolvedValueOnce(false);
    const first = play('a');
    load.resolve(trayOf());
    await expect(first).resolves.toBe(false);
    expect(deps.buzz).not.toHaveBeenCalled();
  });

  it('hold the sound when switched off and wake it in the next tap once on again', () => {
    const { stage, deps, chooseFeel } = setup({ feel: true });
    stage.wake();
    stage.wake();
    expect(deps.watchFeel).toHaveBeenCalledTimes(1);

    chooseFeel(false);
    expect(deps.sleepSound).toHaveBeenCalledTimes(1);

    chooseFeel(true);
    expect(deps.sleepSound).toHaveBeenCalledTimes(1);
    expect(deps.wakeSound).toHaveBeenCalledTimes(2);
    stage.wake();
    expect(deps.wakeSound).toHaveBeenCalledTimes(3);
  });
});

describe('buzzesOnLanding', () => {
  it.each([
    [{ feel: true, drawn: true, cutShort: false }, true],
    [{ feel: false, drawn: true, cutShort: false }, false],
    [{ feel: true, drawn: false, cutShort: false }, false],
    [{ feel: true, drawn: true, cutShort: true }, false],
  ])('%o buzzes: %s', (landing, buzzes) => {
    expect(buzzesOnLanding(landing)).toBe(buzzes);
  });
});
