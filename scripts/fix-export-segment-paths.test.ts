import { describe, expect, it } from 'vitest';
import { dottedSegmentPath } from './fix-export-segment-paths';

describe('dottedSegmentPath', () => {
  it('joins a page segment onto its folder name', () => {
    expect(dottedSegmentPath('__next.campaign', ['__PAGE__.txt'])).toBe('__next.campaign.__PAGE__.txt');
  });

  it('keeps an underscore-prefixed route name', () => {
    expect(dottedSegmentPath('__next._not-found', ['__PAGE__.txt'])).toBe('__next._not-found.__PAGE__.txt');
  });

  it('flattens nested folders with dots', () => {
    expect(dottedSegmentPath('__next.a', ['b', 'c.txt'])).toBe('__next.a.b.c.txt');
  });
});
