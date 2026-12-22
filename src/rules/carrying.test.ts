import { describe, expect, it } from 'vitest';
import { carryingCapacity, coinWeightHundredths } from './carrying';

describe('coinWeightHundredths', () => {
  it.each([
    [0, 0],
    [1, 2],
    [50, 100],
    [51, 102],
  ])('weighs %d coins as %d hundredths of a pound', (count, hundredths) => {
    expect(coinWeightHundredths(count)).toBe(hundredths);
  });
});

describe('carryingCapacity', () => {
  it.each([
    [1, 15],
    [10, 150],
    [30, 450],
  ])('gives Strength %d a capacity of %d pounds', (strength, pounds) => {
    expect(carryingCapacity(strength)).toBe(pounds);
  });
});
