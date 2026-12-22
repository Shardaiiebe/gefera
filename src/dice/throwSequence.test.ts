import { describe, expect, it } from 'vitest';
import { LANDED_MS, throwSequence } from './throwSequence';

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  let reject: (error: unknown) => void = () => undefined;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve));

function setup() {
  const log: string[] = [];
  const timers: { ms: number; run: () => void; cancelled: boolean }[] = [];
  const sequence = throwSequence<string>({
    show: (thrown) => log.push(`show ${thrown ?? 'result'}`),
    clear: () => log.push('clear'),
    after: (ms, run) => {
      const timer = { ms, run, cancelled: false };
      timers.push(timer);
      return () => {
        timer.cancelled = true;
      };
    },
  });
  const landing = (name: string) => () => log.push(`land ${name}`);
  return { sequence, log, timers, landing };
}

describe('throwSequence', () => {
  it(`reveals drawn dice after ${String(LANDED_MS)} ms`, async () => {
    const { sequence, log, timers, landing } = setup();
    sequence.start('a', landing('a'));
    sequence.play('a', () => Promise.resolve(true));
    await flush();
    expect(timers.map((timer) => timer.ms)).toEqual([LANDED_MS]);
    expect(log).toEqual(['show a']);
    timers[0]?.run();
    expect(log).toEqual(['show a', 'clear', 'land a', 'show result']);
  });

  it('reveals at once when no dice were drawn', async () => {
    const { sequence, log, timers, landing } = setup();
    sequence.start('a', landing('a'));
    sequence.play('a', () => Promise.resolve(false));
    await flush();
    expect(timers).toEqual([]);
    expect(log).toEqual(['show a', 'clear', 'land a', 'show result']);
  });

  it('reveals at once when the throw fails', async () => {
    const { sequence, log, timers, landing } = setup();
    sequence.start('a', landing('a'));
    sequence.play('a', () => Promise.reject(new Error('shader')));
    await flush();
    expect(timers).toEqual([]);
    expect(log).toEqual(['show a', 'clear', 'land a', 'show result']);
  });

  it('never reveals a failed throw a new one cut short', async () => {
    const { sequence, log, landing } = setup();
    const first = deferred<boolean>();
    sequence.start('a', landing('a'));
    sequence.play('a', () => first.promise);
    sequence.start('b', landing('b'));
    first.reject(new Error('shader'));
    await flush();
    expect(log).toEqual(['show a', 'clear', 'land a', 'show b']);
  });

  it('runs onLand at once without dice', () => {
    const { sequence, log, landing } = setup();
    sequence.start(null, landing('a'));
    expect(log).toEqual(['land a', 'show result']);
  });

  it('lands the throw before a new one', () => {
    const { sequence, log, landing } = setup();
    sequence.start('a', landing('a'));
    sequence.play('a', () => new Promise(() => undefined));
    sequence.start('b', landing('b'));
    expect(log).toEqual(['show a', 'clear', 'land a', 'show b']);
  });

  it('lands the throw before a new one without dice', () => {
    const { sequence, log, landing } = setup();
    sequence.start('a', landing('a'));
    sequence.start(null, landing('b'));
    expect(log).toEqual(['show a', 'clear', 'land a', 'land b', 'show result']);
  });

  it('lands the throw on a settle, once', async () => {
    const { sequence, log, timers, landing } = setup();
    sequence.start('a', landing('a'));
    sequence.play('a', () => Promise.resolve(true));
    await flush();
    sequence.settle();
    expect(timers[0]?.cancelled).toBe(true);
    expect(log).toEqual(['show a', 'clear', 'land a', 'show result']);
    sequence.settle();
    expect(log.filter((line) => line === 'land a')).toHaveLength(1);
  });

  it('never reveals a throw a new one cut short, nor times it', async () => {
    const { sequence, log, timers, landing } = setup();
    const first = deferred<boolean>();
    sequence.start('a', landing('a'));
    sequence.play('a', () => first.promise);
    sequence.start('b', landing('b'));
    sequence.play('b', () => new Promise(() => undefined));
    first.resolve(true);
    await flush();
    expect(timers).toEqual([]);
    expect(log).toEqual(['show a', 'clear', 'land a', 'show b']);
  });

  it('plays each throw once', () => {
    const { sequence, landing } = setup();
    let runs = 0;
    const run = () => {
      runs += 1;
      return new Promise<boolean>(() => undefined);
    };
    sequence.start('a', landing('a'));
    sequence.play('a', run);
    sequence.play('a', run);
    sequence.play('b', run);
    expect(runs).toBe(1);
  });

  it('cuts the throw short on unmount without landing or revealing it', async () => {
    const { sequence, log, timers, landing } = setup();
    const first = deferred<boolean>();
    sequence.start('a', landing('a'));
    sequence.play('a', () => first.promise);
    sequence.stop();
    first.resolve(true);
    await flush();
    expect(timers).toEqual([]);
    expect(log).toEqual(['show a', 'clear']);
  });

  it('cancels the landed wait on unmount', async () => {
    const { sequence, log, timers, landing } = setup();
    sequence.start('a', landing('a'));
    sequence.play('a', () => Promise.resolve(true));
    await flush();
    sequence.stop();
    expect(timers[0]?.cancelled).toBe(true);
    expect(log).toEqual(['show a', 'clear']);
  });
});
