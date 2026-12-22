import { describe, expect, it } from 'vitest';
import {
  createScrollMemory,
  type Entry,
  entryChangeOutcome,
  noteEntryChange,
  noteInput,
  noteRestored,
  noteScroll,
  reachedTarget,
  rememberScroll,
  type RestorePhase,
  type ScrollMemory,
} from './scrollMemory';

const origin = 'http://tauri.localhost';

describe('rememberScroll', () => {
  it('keeps the latest position per key', () => {
    const positions = new Map<string, number>();
    rememberScroll(positions, 'a', 10, 3);
    rememberScroll(positions, 'a', 25, 3);
    expect(positions.get('a')).toBe(25);
    expect(positions.size).toBe(1);
  });

  it('drops the stalest key when full', () => {
    const positions = new Map<string, number>();
    rememberScroll(positions, 'a', 1, 2);
    rememberScroll(positions, 'b', 2, 2);
    rememberScroll(positions, 'c', 3, 2);
    expect([...positions.keys()]).toEqual(['b', 'c']);
  });

  it('counts a rewrite as fresh', () => {
    const positions = new Map<string, number>();
    rememberScroll(positions, 'a', 1, 2);
    rememberScroll(positions, 'b', 2, 2);
    rememberScroll(positions, 'a', 5, 2);
    rememberScroll(positions, 'c', 3, 2);
    expect([...positions.entries()]).toEqual([
      ['a', 5],
      ['c', 3],
    ]);
  });
});

describe('entryChangeOutcome', () => {
  const campaign = `${origin}/campaign?id=a`;
  const character = `${origin}/character?id=c`;

  it('restores the saved position when Back or Forward reaches another page', () => {
    expect(entryChangeOutcome('traverse', character, campaign, 480)).toEqual({ action: 'restore', target: 480 });
  });

  it('starts at the top when nothing was saved', () => {
    expect(entryChangeOutcome('traverse', campaign, `${origin}/`, undefined)).toEqual({ action: 'restore', target: 0 });
  });

  it('treats another search as another page', () => {
    expect(entryChangeOutcome('traverse', `${origin}/campaign?id=b`, campaign, 90)).toEqual({
      action: 'restore',
      target: 90,
    });
  });

  it('restores when a URL is unknown', () => {
    expect(entryChangeOutcome('traverse', null, campaign, 40)).toEqual({ action: 'restore', target: 40 });
  });

  it('leaves the scroll alone on a traversal within one page', () => {
    expect(entryChangeOutcome('traverse', campaign, campaign, 90)).toEqual({ action: 'stop' });
    expect(entryChangeOutcome('traverse', `${origin}/#top`, `${origin}/`, 90)).toEqual({ action: 'stop' });
  });

  it('keeps a pending restore through a same-page replace', () => {
    expect(entryChangeOutcome('replace', campaign, campaign, 90)).toEqual({ action: 'keep' });
    expect(entryChangeOutcome(null, campaign, campaign, 90)).toEqual({ action: 'keep' });
  });

  it('stops a pending restore on any other change', () => {
    expect(entryChangeOutcome('push', campaign, character, undefined)).toEqual({ action: 'stop' });
    expect(entryChangeOutcome('push', campaign, campaign, 90)).toEqual({ action: 'stop' });
    expect(entryChangeOutcome('replace', character, campaign, 90)).toEqual({ action: 'stop' });
    expect(entryChangeOutcome('replace', null, campaign, 90)).toEqual({ action: 'stop' });
    expect(entryChangeOutcome('reload', campaign, campaign, 90)).toEqual({ action: 'stop' });
  });
});

describe('restore memory', () => {
  const entry = (key: string): Entry => ({ key, url: `${origin}/${key}` });
  const back = (memory: ScrollMemory, from: string, to: string, scrollTop: number) =>
    noteEntryChange(memory, 'traverse', entry(from), entry(to), scrollTop);
  const pending: RestorePhase = { kind: 'pending', key: 'b', target: 480 };
  const held: RestorePhase = { kind: 'held', key: 'b', target: 480 };

  // Back from c, scrolled to 900, to b, saved at 480.
  function leavingC(): ScrollMemory {
    const memory = createScrollMemory();
    memory.positions.set('b', 480);
    expect(back(memory, 'c', 'b', 900)).toEqual({ action: 'restore', target: 480 });
    expect(memory.positions.get('c')).toBe(900);
    expect(memory.phase).toEqual(pending);
    return memory;
  }

  it('records the offset of another entry while a restore is pending', () => {
    const memory = leavingC();
    noteScroll(memory, 'c', 120, true);
    expect(memory.positions.get('c')).toBe(120);
    expect(memory.phase).toEqual(pending);
  });

  it('keeps the skipped page through two fast Backs and a Forward', () => {
    const memory = leavingC();
    noteScroll(memory, 'b', 0, false);
    back(memory, 'b', 'a', 0);
    expect(memory.positions.get('b')).toBe(480);
    expect(memory.phase).toEqual({ kind: 'pending', key: 'a', target: 0 });
    expect(back(memory, 'a', 'b', 0)).toEqual({ action: 'restore', target: 480 });
  });

  it('keeps the target through the loading state until the chase reaches it', () => {
    const memory = leavingC();
    noteScroll(memory, 'b', 0, false);
    noteScroll(memory, 'b', 0, false);
    expect(memory.positions.get('b')).toBe(480);
    noteRestored(memory);
    noteScroll(memory, 'b', 480, true);
    expect(memory.phase).toBeNull();
    back(memory, 'b', 'a', 480);
    expect(back(memory, 'a', 'b', 0)).toEqual({ action: 'restore', target: 480 });
  });

  it('keeps the target when a Back gesture is itself user input', () => {
    const memory = leavingC();
    noteInput(memory);
    expect(memory.phase).toEqual(held);
    back(memory, 'b', 'a', 0);
    expect(back(memory, 'a', 'b', 0)).toEqual({ action: 'restore', target: 480 });
  });

  it('keeps a held target through the clamp of a page that cannot scroll', () => {
    const memory = leavingC();
    noteInput(memory);
    noteScroll(memory, 'b', 0, false);
    expect(memory.phase).toEqual(held);
    expect(memory.positions.get('b')).toBe(480);
    back(memory, 'b', 'a', 0);
    expect(back(memory, 'a', 'b', 0)).toEqual({ action: 'restore', target: 480 });
  });

  it('records the user scroll that follows input', () => {
    const memory = leavingC();
    noteInput(memory);
    noteScroll(memory, 'b', 150, true);
    expect(memory.phase).toBeNull();
    back(memory, 'b', 'a', 150);
    expect(back(memory, 'a', 'b', 0)).toEqual({ action: 'restore', target: 150 });
  });

  it('releases a hold on that entry scroll only', () => {
    const memory = leavingC();
    noteInput(memory);
    noteScroll(memory, 'c', 10, true);
    expect(memory.phase).toEqual(held);
  });

  it('changes nothing on input without a pending restore', () => {
    const memory = createScrollMemory();
    noteInput(memory);
    expect(memory.phase).toBeNull();
    const heldMemory = leavingC();
    noteInput(heldMemory);
    noteInput(heldMemory);
    expect(heldMemory.phase).toEqual(held);
  });

  it('keeps a pending restore through a same-page replace', () => {
    const memory = leavingC();
    expect(noteEntryChange(memory, 'replace', entry('b'), entry('b'), 0)).toEqual({ action: 'keep' });
    expect(memory.phase).toEqual(pending);
    expect(memory.positions.get('b')).toBe(480);
  });

  it('stops a pending restore on a push without recording the page left', () => {
    const memory = leavingC();
    expect(noteEntryChange(memory, 'push', entry('b'), entry('d'), 0)).toEqual({ action: 'stop' });
    expect(memory.phase).toBeNull();
    expect(memory.positions.get('b')).toBe(480);
    expect(memory.positions.has('d')).toBe(false);
  });

  it('has nothing to restore without a current entry', () => {
    const memory = leavingC();
    expect(noteEntryChange(memory, 'traverse', entry('b'), null, 0)).toEqual({ action: 'restore', target: 0 });
    expect(memory.phase).toBeNull();
  });
});

describe('reachedTarget', () => {
  it('accepts a fractional offset', () => {
    expect(reachedTarget(299.5, 300)).toBe(true);
  });

  it('rejects an offset clamped short of the target', () => {
    expect(reachedTarget(120, 300)).toBe(false);
  });
});
