import { describe, expect, it } from 'vitest';
import { maximizeButtonPlace } from './windowControls';

describe('maximizeButtonPlace', () => {
  it('anchors the button to the right edge of the viewport', () => {
    expect(maximizeButtonPlace({ right: 754, width: 46, height: 32 }, 800)).toEqual({
      right: 46,
      width: 46,
      height: 32,
    });
  });

  it('counts whatever sits right of the button, such as a scrollbar', () => {
    expect(maximizeButtonPlace({ right: 737, width: 46, height: 32 }, 800).right).toBe(63);
  });

  it('keeps fractional CSS pixels', () => {
    expect(maximizeButtonPlace({ right: 753.5, width: 46.5, height: 32 }, 800)).toEqual({
      right: 46.5,
      width: 46.5,
      height: 32,
    });
  });
});
