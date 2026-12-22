import type { GameIconKey } from './gameIcons';

export interface RadialPart {
  icon: GameIconKey;
  colour: string;
}

export interface GlyphBox {
  x: number;
  y: number;
  size: number;
}

const CENTRE = 50;
const FIRST_WEDGE_ANGLE = -135;
const WEDGE_RADIUS = 90;
const MAX_ARC_STEP = 30;
const FRAMED_BASE = 62;
const PLAIN_BASE = 100;

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function wedgeStart(index: number, count: number): number {
  return FIRST_WEDGE_ANGLE + (index * 360) / count;
}

function pointAt(degrees: number, distance: number): [number, number] {
  const radians = (degrees * Math.PI) / 180;
  return [CENTRE + distance * Math.cos(radians), CENTRE + distance * Math.sin(radians)];
}

function spread(count: number): { scale: number; distance: number } {
  if (count <= 1) return { scale: 1, distance: 0 };
  if (count === 2) return { scale: 0.7, distance: 0.2 };
  if (count === 3) return { scale: 0.6, distance: 0.25 };
  return { scale: 0.5, distance: 0.32 };
}

export function wedgePoints(index: number, count: number): string {
  const start = wedgeStart(index, count);
  const sweep = 360 / count;
  const steps = Math.ceil(sweep / MAX_ARC_STEP);
  const arc = Array.from({ length: steps + 1 }, (_, step) => pointAt(start + (sweep * step) / steps, WEDGE_RADIUS));
  const outline: [number, number][] = [[CENTRE, CENTRE], ...arc];
  return outline.map(([x, y]) => `${String(round(x))},${String(round(y))}`).join(' ');
}

export function glyphBox(index: number, count: number, framed: boolean): GlyphBox {
  const base = framed ? FRAMED_BASE : PLAIN_BASE;
  const { scale, distance } = spread(count);
  const size = base * scale;
  const [x, y] = pointAt(wedgeStart(index, count) + 180 / count, base * distance);
  return { x: round(x - size / 2), y: round(y - size / 2), size: round(size) };
}
