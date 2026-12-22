import { describe, expect, it } from 'vitest';
import { dotRows, showsDots } from './resourceDots';

describe('dotRows', () => {
  it('fills the uses left first, then the spent ones', () => {
    expect(dotRows(2, 3)).toEqual([[true, true, false]]);
    expect(dotRows(0, 1)).toEqual([[false]]);
  });

  it('wraps into rows of exactly ten', () => {
    const rows = dotRows(13, 25);
    expect(rows.map((row) => row.length)).toEqual([10, 10, 5]);
    expect(rows[0]?.every(Boolean)).toBe(true);
    expect(rows[1]?.filter(Boolean)).toHaveLength(3);
    expect(rows[2]?.some(Boolean)).toBe(false);
    expect(dotRows(10, 10)).toEqual([Array.from({ length: 10 }, () => true)]);
  });

  it('keeps the count within the maximum', () => {
    expect(dotRows(5, 3)).toEqual([[true, true, true]]);
    expect(dotRows(-1, 2)).toEqual([[false, false]]);
    expect(dotRows(0, 0)).toEqual([]);
  });
});

describe('showsDots', () => {
  it('shows dots up to a maximum of twenty and the number above it', () => {
    expect(showsDots(1)).toBe(true);
    expect(showsDots(20)).toBe(true);
    expect(showsDots(21)).toBe(false);
    expect(showsDots(100)).toBe(false);
  });
});
