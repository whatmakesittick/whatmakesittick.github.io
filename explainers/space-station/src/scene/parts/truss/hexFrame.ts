import { PUMP_BAY, TRUSS } from '../../../model/layout';
import type { Span } from '../../../model/layout';
import { LOOKS } from '../../finishes';
import { lattice } from '../fittings';
import type { Face } from '../fittings';
import type { Bins } from './bins';

export const HALF_HEIGHT = TRUSS.halfHeight;
export const HALF_WIDTH = TRUSS.halfWidth;
const STRUT = 0.055;
export const OPEN_BAY = { from: 7.9, to: 12.1, clear: 0.45 } as const;

export const HEX: readonly (readonly [number, number])[] = [
  [-HALF_WIDTH, HALF_HEIGHT],
  [0.25, HALF_HEIGHT],
  [1.02, 1.12],
  [1.02, -1.12],
  [0.25, -HALF_HEIGHT],
  [-HALF_WIDTH, -HALF_HEIGHT],
];

export const SLOT_FACE = 2;
export const BACK_FACE = 5;

function insideBay(z: number): boolean {
  return Math.abs(z) > PUMP_BAY.from && Math.abs(z) < PUMP_BAY.to;
}

function insideOpenBay(z: number): boolean {
  return Math.abs(z) > OPEN_BAY.from && Math.abs(z) < OPEN_BAY.to;
}

export function hexRing(b: Bins, bay: Bins, z: number, thick: number): void {
  HEX.forEach(([x, y], i) => {
    if (i === SLOT_FACE && insideBay(z)) return;
    const { metal } = i === SLOT_FACE && insideOpenBay(z) ? bay : b;
    const [nx, ny] = HEX[(i + 1) % HEX.length];
    const length = Math.hypot(nx - x, ny - y);
    metal.box(LOOKS.aluminium, [(x + nx) / 2, (y + ny) / 2, z], [length, thick, thick], {
      turn: [0, 0, Math.atan2(ny - y, nx - x)],
    });
  });
}

export function hexFace(
  b: Bins,
  index: number,
  from: number,
  to: number,
  bays: number,
  crossed: boolean,
): void {
  const [x, y] = HEX[index];
  const [nx, ny] = HEX[(index + 1) % HEX.length];
  lattice(
    b.metal,
    LOOKS.aluminium,
    [
      [x, y, from],
      [x, y, to],
      [nx, ny, to],
      [nx, ny, from],
    ],
    bays,
    crossed ? STRUT : STRUT * 0.7,
    crossed,
  );
}

export function slopeFace(
  sign: number,
  start: number,
  up: 1 | -1,
): Face & { readonly width: number } {
  const [[x0, y0], [x1, y1]] = [HEX[1], HEX[2]];
  const width = Math.hypot(x1 - x0, y1 - y0);
  return {
    origin: [(x0 + x1) / 2, (up * (y0 + y1)) / 2, sign * start],
    along: [0, 0, sign],
    across: [(x1 - x0) / width, (up * (y1 - y0)) / width, 0],
    out: [(y0 - y1) / width, (up * (x1 - x0)) / width, 0],
    width,
  };
}

export function slotFace(b: Bins, bay: Bins, sign: number, span: Span): void {
  const stretches: readonly (readonly [into: Bins, from: number, to: number, bays: number])[] = [
    [b, span.from, OPEN_BAY.from, 1],
    [bay, OPEN_BAY.from, PUMP_BAY.from, 1],
    [bay, PUMP_BAY.to, OPEN_BAY.to, 1],
    [b, OPEN_BAY.to, span.to, 4],
  ];
  stretches.forEach(([into, from, to, bays]) =>
    hexFace(into, SLOT_FACE, sign * from, sign * to, bays, true),
  );
}
