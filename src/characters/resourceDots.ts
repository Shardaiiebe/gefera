export const DOTS_PER_ROW = 10;
export const MOST_DOTS = 20;

export function showsDots(max: number): boolean {
  return max <= MOST_DOTS;
}

export function dotRows(left: number, max: number): boolean[][] {
  const kept = Math.min(Math.max(left, 0), max);
  const rows: boolean[][] = [];
  for (let start = 0; start < max; start += DOTS_PER_ROW) {
    const size = Math.min(DOTS_PER_ROW, max - start);
    rows.push(Array.from({ length: size }, (_, index) => start + index < kept));
  }
  return rows;
}
