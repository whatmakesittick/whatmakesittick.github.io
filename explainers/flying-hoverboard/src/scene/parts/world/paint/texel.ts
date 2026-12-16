import { smoothstep } from '@core/math';
import { hash2 } from '../noise';

export type Rgba = readonly [r: number, g: number, b: number, a: number];
export type Painter = (u: number, v: number) => Rgba;

const OPAQUE = 1;
const CROWN_JITTER = 0.7;
const CROWN_RADIUS = { from: 0.42, span: 0.2 } as const;
const NEIGHBOURS = [-1, 0, 1] as const;

export function grey(level: number, alpha = OPAQUE): Rgba {
  return [level, level, level, alpha];
}

export function band(value: number, centre: number, width: number): number {
  return Math.exp(-(((value - centre) / width) ** 2));
}

export function ramp(value: number, from: number, to: number): number {
  return smoothstep(value, from, to);
}

function wrapCell(index: number, cells: number): number {
  return ((index % cells) + cells) % cells;
}

export function crowns(u: number, v: number, cells: number, seed: number): number {
  const x = u * cells;
  const y = v * cells;
  const column = Math.floor(x);
  const row = Math.floor(y);
  let best = 0;
  for (const dy of NEIGHBOURS) {
    for (const dx of NEIGHBOURS) {
      const i = wrapCell(column + dx, cells);
      const j = wrapCell(row + dy, cells);
      const cx = column + dx + 0.5 + CROWN_JITTER * (hash2(i, j, seed) - 0.5);
      const cy = row + dy + 0.5 + CROWN_JITTER * (hash2(j, i, seed + 1) - 0.5);
      const radius = CROWN_RADIUS.from + CROWN_RADIUS.span * hash2(i, j, seed + 2);
      const reach = Math.hypot(x - cx, y - cy) / radius;
      if (reach >= 1) continue;
      const dome = Math.sqrt(1 - reach * reach);
      best = Math.max(best, dome * (1 + (cy - y) / radius) * 0.5 + 0.5 * dome);
    }
  }
  return best;
}

export function pixelHash(u: number, v: number, size: number, seed: number): number {
  return hash2(Math.floor(u * size), Math.floor(v * size), seed);
}
