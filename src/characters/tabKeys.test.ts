import { describe, expect, it } from 'vitest';
import { menuIndexForKey, tabIndexForKey } from './tabKeys';

describe('tabIndexForKey', () => {
  it('moves right and wraps', () => {
    expect(tabIndexForKey('ArrowRight', 0, 2)).toBe(1);
    expect(tabIndexForKey('ArrowRight', 1, 2)).toBe(0);
  });

  it('moves left and wraps', () => {
    expect(tabIndexForKey('ArrowLeft', 1, 2)).toBe(0);
    expect(tabIndexForKey('ArrowLeft', 0, 2)).toBe(1);
  });

  it('jumps to the ends', () => {
    expect(tabIndexForKey('Home', 1, 3)).toBe(0);
    expect(tabIndexForKey('End', 0, 3)).toBe(2);
  });

  it('ignores other keys', () => {
    expect(tabIndexForKey('a', 0, 2)).toBeNull();
  });
});

describe('menuIndexForKey', () => {
  it('moves down and up with wrapping', () => {
    expect(menuIndexForKey('ArrowDown', 2, 3)).toBe(0);
    expect(menuIndexForKey('ArrowUp', 0, 3)).toBe(2);
    expect(menuIndexForKey('ArrowDown', 0, 3)).toBe(1);
  });

  it('jumps to the ends', () => {
    expect(menuIndexForKey('Home', 2, 3)).toBe(0);
    expect(menuIndexForKey('End', 0, 3)).toBe(2);
  });

  it('ignores other keys', () => {
    expect(menuIndexForKey('ArrowLeft', 0, 3)).toBeNull();
  });
});
