import type { DieType, RollEvent } from 'pollyroll';
import { geferaSpawn } from 'pollyroll/render';
import { describe, expect, it } from 'vitest';

const { bodyRadii, createSeedRng, defaultDieScale, fitScale, scatterSpots, throwWave, trayBounds } = geferaSpawn;

// The dice area at 360 px and at the widest dialog, and a wide window.
const ASPECTS = [1.35, 1.6, 2.2];
const SEEDS = 300;

const seedOf = (index: number) => (Math.imul(index + 1, 2654435761) >>> 0).toString(16).padStart(8, '0').repeat(4);

function radiiOf(...counts: [number, DieType][]): number[] {
  const event: RollEvent = {
    v: 1,
    id: 'spawn',
    notation: counts.map(([count, die]) => `${String(count)}${die}`).join('+'),
    dice: counts.flatMap(([count, type], group) => Array.from({ length: count }, () => ({ type, value: null, group, wave: 0 }))),
    modifier: 0,
    seed: seedOf(0),
    createdAt: 0,
  };
  return bodyRadii(event);
}

function spawn(radii: readonly number[], aspect: number, seed: string) {
  const bounds = trayBounds(aspect, fitScale(defaultDieScale, radii, aspect));
  let scattered = false;
  const states = throwWave(createSeedRng(seed), radii, bounds, [], [], (...args) => {
    const spots = scatterSpots(...args);
    scattered = spots !== null;
    return spots;
  });
  return { bounds, positions: states.map((state) => state.position), scattered };
}

function closest(positions: readonly (readonly [number, number, number])[]): number {
  let best = Infinity;
  positions.forEach(([x, y, z], index) => {
    for (const [ox, oy, oz] of positions.slice(index + 1)) {
      best = Math.min(best, Math.sqrt((x - ox) ** 2 + (y - oy) ** 2 + (z - oz) ** 2));
    }
  });
  return best;
}

const rolls: [string, number[]][] = [
  ['1d20', radiiOf([1, 'd20'])],
  ['8d6', radiiOf([8, 'd6'])],
  ['20d6', radiiOf([20, 'd6'])],
  ['30d6', radiiOf([30, 'd6'])],
  ['30d4', radiiOf([30, 'd4'])],
  ['30 mixed', radiiOf([10, 'd4'], [10, 'd8'], [10, 'd20'])],
  ['15d100', radiiOf([15, 'd100'])],
];

describe('the patched spawn of pollyroll', () => {
  it('draws a d100 as two bodies', () => {
    expect(radiiOf([15, 'd100'])).toHaveLength(30);
  });

  it.each(rolls)('scatters %s without overlaps inside the tray, never in the grid', (_, radii) => {
    const rMax = Math.max(...radii);
    for (const aspect of ASPECTS) {
      for (let index = 0; index < SEEDS; index++) {
        const { bounds, positions, scattered } = spawn(radii, aspect, seedOf(index));
        expect(scattered).toBe(true);
        expect(closest(positions)).toBeGreaterThanOrEqual(2 * rMax);
        positions.forEach(([x, , z], die) => {
          const radius = radii[die] ?? rMax;
          expect(x).toBeGreaterThanOrEqual(bounds.minX + radius);
          expect(x).toBeLessThanOrEqual(bounds.maxX - radius);
          expect(z).toBeGreaterThanOrEqual(bounds.minZ + radius);
          expect(z).toBeLessThanOrEqual(bounds.maxZ - radius);
        });
      }
    }
  });

  it('starts the same way for the same seed', () => {
    const radii = radiiOf([20, 'd6']);
    expect(spawn(radii, 1.35, seedOf(7)).positions).toEqual(spawn(radii, 1.35, seedOf(7)).positions);
    expect(spawn(radii, 1.35, seedOf(7)).positions).not.toEqual(spawn(radii, 1.35, seedOf(8)).positions);
  });
});
