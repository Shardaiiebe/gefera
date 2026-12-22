// SRD 5.1 (PDF page 62), Equipment, Coins: "fifty coins weigh a pound".
export const COINS_PER_POUND = 50;

// SRD 5.1 (PDF page 79), Using Ability Scores, Lifting and Carrying: "Strength score multiplied by 15".
export const CARRYING_CAPACITY_PER_STRENGTH = 15;

const HUNDREDTHS_PER_POUND = 100;

export function coinWeightHundredths(count: number): number {
  return count * (HUNDREDTHS_PER_POUND / COINS_PER_POUND);
}

export function carryingCapacity(strength: number): number {
  return strength * CARRYING_CAPACITY_PER_STRENGTH;
}
