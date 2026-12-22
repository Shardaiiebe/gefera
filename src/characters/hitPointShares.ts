export interface HitPointShares {
  current: number;
  temporary: number;
}

// The bar spans the maximum, or current plus temporary HP when they reach past it, so both always show.
export function hitPointShares(current: number, temporary: number, max: number): HitPointShares {
  const span = Math.max(max, current + temporary);
  if (span <= 0) {
    return { current: 0, temporary: 0 };
  }
  return { current: (current / span) * 100, temporary: (temporary / span) * 100 };
}
