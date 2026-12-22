import { describe, expect, it } from 'vitest';
import { glyphBox, wedgePoints } from './radial';

const points = (text: string) => text.split(' ').map((pair) => pair.split(',').map(Number));
const angleOf = ([x = 0, y = 0]: number[]) => (Math.atan2(y - 50, x - 50) * 180) / Math.PI;

describe('wedgePoints', () => {
  it('starts at the centre and runs from the upper left clockwise', () => {
    const [centre, first, ...rest] = points(wedgePoints(0, 2));
    expect(centre).toEqual([50, 50]);
    expect(angleOf(first ?? [])).toBeCloseTo(-135, 1);
    expect(angleOf(rest.at(-1) ?? [])).toBeCloseTo(45, 1);
  });

  it('keeps arc points at most 30 degrees apart, at radius 90', () => {
    for (const count of [2, 3, 4, 6]) {
      const arc = points(wedgePoints(1, count)).slice(1);
      expect(arc.length - 1).toBe(Math.ceil(360 / count / 30));
      for (const [x = 0, y = 0] of arc) {
        expect(Math.hypot(x - 50, y - 50)).toBeCloseTo(90, 1);
      }
    }
  });

  it('cuts six types into sixths', () => {
    const arc = points(wedgePoints(5, 6)).slice(1);
    expect(angleOf(arc[0] ?? [])).toBeCloseTo(165, 1);
    expect(angleOf(arc.at(-1) ?? [])).toBeCloseTo(-135, 1);
  });
});

describe('glyphBox', () => {
  it('draws one glyph at full size without the frame', () => {
    expect(glyphBox(0, 1, false)).toEqual({ x: 0, y: 0, size: 100 });
  });

  it('draws one glyph in a 62 unit box inside the frame', () => {
    expect(glyphBox(0, 1, true)).toEqual({ x: 19, y: 19, size: 62 });
  });

  it.each([
    [2, 0.7, 0.2],
    [3, 0.6, 0.25],
    [4, 0.5, 0.32],
    [6, 0.5, 0.32],
  ])('shrinks and pushes out %i glyphs along their wedge', (count, scale, distance) => {
    for (const framed of [false, true]) {
      const base = framed ? 62 : 100;
      for (let index = 0; index < count; index++) {
        const box = glyphBox(index, count, framed);
        const middle = ((-135 + (index + 0.5) * (360 / count)) * Math.PI) / 180;
        expect(box.size).toBeCloseTo(base * scale, 1);
        expect(box.x + box.size / 2).toBeCloseTo(50 + base * distance * Math.cos(middle), 1);
        expect(box.y + box.size / 2).toBeCloseTo(50 + base * distance * Math.sin(middle), 1);
      }
    }
  });
});
