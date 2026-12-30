import { FULL_TURN } from '@core/math';

export interface StraitData {
  readonly heights: string;
  readonly azimuths: number;
  readonly rings: number;
  readonly nearestM: number;
  readonly farthestM: number;
  readonly highestM: number;
  readonly eyeM: number;
}

export interface StraitGrid {
  readonly azimuths: number;
  readonly rings: number;
  readonly heights: Float32Array;
  distanceOf(ring: number): number;
  azimuthOf(column: number): number;
}

const BYTE = 256;
const BRIGHTEST = 255;

export function readStrait(data: StraitData): StraitGrid {
  const { azimuths, rings, nearestM, farthestM, highestM } = data;
  const steps = atob(data.heights);
  const heights = new Float32Array(azimuths * rings);
  let shade = 0;
  for (let index = 0; index < heights.length; index += 1) {
    const before = index % azimuths === 0 ? 0 : shade;
    shade = (before + steps.charCodeAt(index)) % BYTE;
    heights[index] = highestM * (shade / BRIGHTEST) ** 2;
  }
  const growth = (farthestM / nearestM) ** (1 / (rings - 1));
  return {
    azimuths,
    rings,
    heights,
    distanceOf: (ring) => nearestM * growth ** ring,
    azimuthOf: (column) => (FULL_TURN * column) / azimuths,
  };
}
