import { describe, expect, it } from 'vitest';
import { DICE } from '@/rules/dice';
import { randomDie, randomDieFrom } from './randomDie';

const RANGE = 2 ** 32;

function fakeBytes(values: readonly number[]): { fill: (bytes: Uint8Array) => void; draws: () => number } {
  const queue = [...values];
  let draws = 0;
  return {
    draws: () => draws,
    fill: (bytes) => {
      const value = queue.shift();
      if (value === undefined) {
        throw new Error('The fake byte source ran out.');
      }
      draws++;
      new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).setUint32(0, value);
    },
  };
}

describe('randomDieFrom', () => {
  it('maps the drawn number to a face from 1 to the sides', () => {
    const source = fakeBytes([0, 5, 6, 99]);
    const roll = randomDieFrom(source.fill);
    expect(roll(6)).toBe(1);
    expect(roll(6)).toBe(6);
    expect(roll(6)).toBe(1);
    expect(roll(100)).toBe(100);
  });

  it('draws again above the last whole block of faces', () => {
    const limit6 = RANGE - (RANGE % 6);
    const source = fakeBytes([RANGE - 1, limit6, limit6 - 1]);
    expect(randomDieFrom(source.fill)(6)).toBe(((limit6 - 1) % 6) + 1);
    expect(source.draws()).toBe(3);
  });

  it('rejects exactly the top partial block for d100', () => {
    const limit = RANGE - (RANGE % 100);
    expect(limit).toBe(0xffffffa0);
    const source = fakeBytes([limit, limit - 1]);
    expect(randomDieFrom(source.fill)(100)).toBe(100);
    expect(source.draws()).toBe(2);
  });

  it.each(DICE)('gives every face of a d%i equally often among the accepted numbers', (sides) => {
    const limit = RANGE - (RANGE % sides);
    expect(limit % sides).toBe(0);
    const lastBlock = Array.from({ length: sides }, (_, index) => limit - sides + index);
    const roll = randomDieFrom(fakeBytes(lastBlock).fill);
    const faces = lastBlock.map(() => roll(sides)).sort((a, b) => a - b);
    expect(faces).toEqual(Array.from({ length: sides }, (_, index) => index + 1));
  });

  it('refuses a die without whole sides', () => {
    const roll = randomDieFrom(fakeBytes([]).fill);
    expect(() => roll(0)).toThrow(RangeError);
    expect(() => roll(2.5)).toThrow(RangeError);
  });
});

describe('randomDie', () => {
  it('rolls within the faces with the Web Crypto source', () => {
    for (let index = 0; index < 500; index++) {
      const value = randomDie(20);
      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(20);
      expect(Number.isInteger(value)).toBe(true);
    }
  });
});
