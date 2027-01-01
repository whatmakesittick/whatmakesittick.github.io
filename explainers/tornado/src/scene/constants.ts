import { toRadians } from '@core/math';

export const METRE = 1;
export const EAST = [1, 0, 0] as const;
export const NORTH = [0, 0, -1] as const;
export const SUN = { azimuthDeg: 256, elevationDeg: 47 } as const;
export const HAZE_M = 165_000;

export const LAYERS = { sky: -5, cloud: 3, streams: 4, marks: 5 } as const;

export type Triple = readonly [number, number, number];
export type Pair = readonly [number, number];

export function towards(azimuthDeg: number, elevationDeg: number): Triple {
  const azimuth = toRadians(azimuthDeg);
  const elevation = toRadians(elevationDeg);
  const flat = Math.cos(elevation);
  return [Math.sin(azimuth) * flat, Math.sin(elevation), -Math.cos(azimuth) * flat];
}

export const TO_SUN = towards(SUN.azimuthDeg, SUN.elevationDeg);

export const STORM_BOX = {
  from: [-17_000, -300, -24_000],
  size: [62_000, 16_300, 40_000],
} as const satisfies { from: Triple; size: Triple };
