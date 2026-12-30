import { FULL_TURN, toRadians, wrapAngle } from '@core/math';
import { straitData } from './strait.data';
import { readStrait } from './straitData';
import type { StraitGrid } from './straitData';

const METRES_PER_KM = 1000;

export interface Peak {
  readonly height: number;
  readonly km: number;
}

export type Reach = readonly [fromKm: number, toKm: number];

export function strait(): {
  grid: StraitGrid;
  highestNear(azimuthDeg: number, halfWidthDeg: number, reach: Reach): Peak;
} {
  const grid = readStrait(straitData);
  return {
    grid,
    highestNear(azimuthDeg, halfWidthDeg, [from, to]) {
      let best: Peak = { height: 0, km: 0 };
      grid.heights.forEach((height, index) => {
        const km = grid.distanceOf(Math.floor(index / grid.azimuths)) / METRES_PER_KM;
        const off = wrapAngle(grid.azimuthOf(index % grid.azimuths) - toRadians(azimuthDeg));
        const near = Math.abs(off) <= toRadians(halfWidthDeg) + FULL_TURN / grid.azimuths / 2;
        if (near && km >= from && km <= to && height > best.height) best = { height, km };
      });
      return best;
    },
  };
}
