import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileUrl, workerSource } from './build-sw';

describe('fileUrl', () => {
  it('serves the index page at the root', () => {
    expect(fileUrl('index.html')).toBe('/');
  });

  it('drops the extension of a page', () => {
    expect(fileUrl('character.html')).toBe('/character');
  });

  it('keeps other files as they are', () => {
    expect(fileUrl(join('_next', 'static', 'chunks', 'a.js'))).toBe('/_next/static/chunks/a.js');
  });
});

describe('workerSource', () => {
  it('names the cache after the list, so a changed file gives a new worker', () => {
    const before = workerSource([{ url: '/', hash: 'a', page: true }]);
    const after = workerSource([{ url: '/', hash: 'b', page: true }]);
    expect(before).not.toBe(after);
    expect(before).toContain('const PAGES = new Set(["/"])');
  });
});
