import { clamp, smoothstep } from '@core/math';

export const BREAKS = {
  uproot: { from: 150, to: 176 },
  snap: { from: 182, to: 200 },
  strip: { from: 215, to: 265 },
} as const;

const BENDS = { from: 70, to: 230 } as const;
const LEAVES = { from: 105, to: 215 } as const;

export function bendOf(gustKmh: number): number {
  return clamp((gustKmh - BENDS.from) / (BENDS.to - BENDS.from), 0, 1);
}

export function leavesLeft(gustKmh: number): number {
  return 1 - smoothstep(gustKmh, LEAVES.from, LEAVES.to);
}
