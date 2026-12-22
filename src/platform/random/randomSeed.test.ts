import { describe, expect, it } from 'vitest';
import { randomSeed } from './randomSeed';

describe('randomSeed', () => {
  it('is 32 lowercase hex characters, new each time', () => {
    const seed = randomSeed();
    expect(seed).toMatch(/^[0-9a-f]{32}$/);
    expect(randomSeed()).not.toBe(seed);
  });
});
