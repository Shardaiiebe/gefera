import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
});

const flush = () => new Promise<void>((resolve) => setTimeout(resolve));

async function loadAudio() {
  vi.resetModules();
  return import('./audio');
}

function stubAudioContext(
  state: AudioContextState | 'interrupted',
  resume: () => Promise<void>,
  suspend: () => Promise<void> = () => Promise.resolve(),
) {
  const created = vi.fn();
  vi.stubGlobal(
    'AudioContext',
    class {
      state = state;
      resume = resume;
      suspend = suspend;
      constructor() {
        created();
      }
    },
  );
  return created;
}

// The app shows an unhandled rejection as an error message. Not a vi.fn: it would handle the rejection itself.
function watchedRefusal(name: string) {
  let handled = false;
  const refuse = () => {
    const promise = Promise.reject(new Error(name));
    const then = promise.then.bind(promise);
    promise.then = (onFulfilled, onRejected) => {
      handled ||= onRejected != null;
      return then(onFulfilled, onRejected);
    };
    return promise;
  };
  return { refuse, handled: () => handled };
}

describe('wakeAudio', () => {
  it('makes one context and resumes it while suspended', async () => {
    const resume = vi.fn(() => Promise.resolve());
    const created = stubAudioContext('suspended', resume);
    const { wakeAudio } = await loadAudio();

    wakeAudio();
    wakeAudio();

    expect(created).toHaveBeenCalledTimes(1);
    expect(resume).toHaveBeenCalledTimes(2);
  });

  it('resumes a context interrupted by a call or the background', async () => {
    const resume = vi.fn(() => Promise.resolve());
    stubAudioContext('interrupted', resume);
    const { wakeAudio } = await loadAudio();

    wakeAudio();

    expect(resume).toHaveBeenCalledTimes(1);
  });

  it.each(['running', 'closed'] as const)('leaves a %s context as it is', async (state) => {
    const resume = vi.fn(() => Promise.resolve());
    stubAudioContext(state, resume);
    const { wakeAudio } = await loadAudio();

    wakeAudio();

    expect(resume).not.toHaveBeenCalled();
  });

  it('stays quiet when the context cannot be made', async () => {
    vi.stubGlobal(
      'AudioContext',
      vi.fn(() => {
        throw new Error('NotSupportedError');
      }),
    );
    const { playingAudio, wakeAudio } = await loadAudio();

    expect(() => {
      wakeAudio();
    }).not.toThrow();
    expect(playingAudio()).toBeNull();
  });

  it('stays quiet without Web Audio', async () => {
    vi.stubGlobal('AudioContext', undefined);
    const { playingAudio, wakeAudio } = await loadAudio();

    expect(() => {
      wakeAudio();
    }).not.toThrow();
    expect(playingAudio()).toBeNull();
  });

  it('swallows a refused resume', async () => {
    const refusal = watchedRefusal('NotAllowedError');
    stubAudioContext('suspended', refusal.refuse);
    const { wakeAudio } = await loadAudio();

    wakeAudio();

    expect(refusal.handled()).toBe(true);
  });
});

describe('playingAudio', () => {
  it('is nothing before a tap woke the sound', async () => {
    stubAudioContext('running', () => Promise.resolve());
    const { playingAudio } = await loadAudio();

    expect(playingAudio()).toBeNull();
  });

  it('is the woken context before it reports running', async () => {
    stubAudioContext('suspended', () => Promise.resolve());
    const { playingAudio, wakeAudio } = await loadAudio();
    wakeAudio();

    expect(playingAudio()).not.toBeNull();
  });

  it('hands out the woken context once it runs', async () => {
    stubAudioContext('running', () => Promise.resolve());
    const { playingAudio, wakeAudio } = await loadAudio();
    wakeAudio();

    expect(playingAudio()).not.toBeNull();
  });

  it('is nothing once the context is closed', async () => {
    stubAudioContext('closed', () => Promise.resolve());
    const { playingAudio, wakeAudio } = await loadAudio();
    wakeAudio();

    expect(playingAudio()).toBeNull();
  });

  it('is nothing after a refused resume', async () => {
    stubAudioContext('suspended', () => Promise.reject(new Error('NotAllowedError')));
    const { playingAudio, wakeAudio } = await loadAudio();
    wakeAudio();
    await flush();

    expect(playingAudio()).toBeNull();
  });

  it('keeps the context woken by a later tap when an earlier resume is refused', async () => {
    const resume = vi
      .fn<() => Promise<void>>()
      .mockImplementationOnce(() => Promise.reject(new Error('NotAllowedError')))
      .mockResolvedValue(undefined);
    stubAudioContext('suspended', resume);
    const { playingAudio, wakeAudio } = await loadAudio();
    wakeAudio();
    wakeAudio();
    await flush();

    expect(playingAudio()).not.toBeNull();
  });
});

describe('sleepAudio', () => {
  it('suspends the context and holds it back until the next tap', async () => {
    const resume = vi.fn(() => Promise.resolve());
    const suspend = vi.fn(() => Promise.resolve());
    stubAudioContext('running', resume, suspend);
    const { playingAudio, sleepAudio, wakeAudio } = await loadAudio();
    wakeAudio();

    sleepAudio();

    expect(suspend).toHaveBeenCalledTimes(1);
    expect(playingAudio()).toBeNull();
  });

  it('wakes the suspended context again in the next tap', async () => {
    const resume = vi.fn(() => Promise.resolve());
    stubAudioContext('suspended', resume);
    const { playingAudio, sleepAudio, wakeAudio } = await loadAudio();
    wakeAudio();
    sleepAudio();

    wakeAudio();

    expect(resume).toHaveBeenCalledTimes(2);
    expect(playingAudio()).not.toBeNull();
  });

  it('does nothing before a tap made the sound', async () => {
    const suspend = vi.fn(() => Promise.resolve());
    const created = stubAudioContext('running', () => Promise.resolve(), suspend);
    const { sleepAudio } = await loadAudio();

    sleepAudio();

    expect(created).not.toHaveBeenCalled();
    expect(suspend).not.toHaveBeenCalled();
  });

  it('swallows a refused suspend', async () => {
    const refusal = watchedRefusal('InvalidStateError');
    stubAudioContext('running', () => Promise.resolve(), refusal.refuse);
    const { sleepAudio, wakeAudio } = await loadAudio();
    wakeAudio();

    sleepAudio();

    expect(refusal.handled()).toBe(true);
  });
});

describe('buzz', () => {
  it('vibrates for the given time', async () => {
    const vibrate = vi.fn(() => true);
    vi.stubGlobal('navigator', { vibrate });
    const { buzz } = await import('./vibration');

    buzz(30);

    expect(vibrate).toHaveBeenCalledWith(30);
  });

  it('does nothing without vibration', async () => {
    vi.stubGlobal('navigator', {});
    const { buzz } = await import('./vibration');

    expect(() => {
      buzz(30);
    }).not.toThrow();
  });

  it('never throws when vibrating fails', async () => {
    vi.stubGlobal('navigator', {
      vibrate: () => {
        throw new TypeError('blocked');
      },
    });
    const { buzz } = await import('./vibration');

    expect(() => {
      buzz(30);
    }).not.toThrow();
  });
});
