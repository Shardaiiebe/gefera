import type { RandomDie } from '@/rules/dice';

export type FillRandomBytes = (bytes: Uint8Array) => void;

const BYTES = 4;
const RANGE = 2 ** (8 * BYTES);

// Rejection sampling: values from the top partial block of `sides` are drawn again, so every face is equally likely.
export function randomDieFrom(fill: FillRandomBytes): RandomDie {
  const bytes = new Uint8Array(BYTES);
  const view = new DataView(bytes.buffer);
  return (sides) => {
    if (!Number.isInteger(sides) || sides < 1 || sides > RANGE) {
      throw new RangeError(`A die needs 1 to ${String(RANGE)} sides, got ${String(sides)}.`);
    }
    const limit = RANGE - (RANGE % sides);
    for (;;) {
      fill(bytes);
      const value = view.getUint32(0);
      if (value < limit) {
        return (value % sides) + 1;
      }
    }
  };
}

export const randomDie: RandomDie = randomDieFrom((bytes) => {
  crypto.getRandomValues(bytes);
});
