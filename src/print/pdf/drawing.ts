import type { FontRole } from './fontFaces';

// Positions in PDF points from the top left of the page; a text's y is its baseline.
export type Op =
  | { kind: 'text'; x: number; y: number; text: string; font: FontRole; size: number }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; width: number }
  | { kind: 'rect'; x: number; y: number; width: number; height: number; radius: number; line: number }
  | { kind: 'circle'; x: number; y: number; radius: number; line: number; filled: boolean };

export interface Measure {
  width(text: string, font: FontRole, size: number): number;
}

// An unbreakable strip of a column, drawn from its own top left. `header` is drawn again above it when it starts a
// new column, so a split table keeps its column labels.
export interface Piece {
  height: number;
  gapBefore: number;
  keepWithNext: boolean;
  header: Piece | null;
  ops: Op[];
}

export interface LayoutStyle {
  headingScale: number;
}

export const SIZES = {
  body: 8.5,
  small: 6.5,
  table: 8,
  title: 10.5,
  stat: 15,
  statNote: 8,
  page: 16,
  footer: 7,
  notice: 6,
} as const;

export const LINE_SPACING = 1.25;

export function lineHeight(size: number): number {
  return size * LINE_SPACING;
}

export function baselineOf(top: number, size: number): number {
  return top + size;
}

export function shift(ops: readonly Op[], dx: number, dy: number): Op[] {
  return ops.map((op) => {
    switch (op.kind) {
      case 'line':
        return { ...op, x1: op.x1 + dx, y1: op.y1 + dy, x2: op.x2 + dx, y2: op.y2 + dy };
      default:
        return { ...op, x: op.x + dx, y: op.y + dy };
    }
  });
}

export function piece(height: number, ops: Op[], patch: Partial<Omit<Piece, 'height' | 'ops'>> = {}): Piece {
  return { height, ops, gapBefore: 0, keepWithNext: false, header: null, ...patch };
}
