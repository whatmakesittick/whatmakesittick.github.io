import type { Point } from '../ids';

export const METRES_PER_UNIT = 100;
export const METRES_PER_KM = 1000;
export const GRAVITY = 9.81;
export const KMH_PER_MS = 3.6;

export const ORIGIN = {
  latitude: 19.4053,
  longitude: -155.2912,
  easting: 259_391,
  northing: 2_147_273,
  elevationM: 1100,
} as const;

const METRES_PER_DEGREE = { latitude: 110_697, longitude: 105_034 } as const;

export function toUnits(metres: number): number {
  return metres / METRES_PER_UNIT;
}

export function toMetres(units: number): number {
  return units * METRES_PER_UNIT;
}

export function heightOfElevation(elevationM: number): number {
  return toUnits(elevationM - ORIGIN.elevationM);
}

export function elevationOf(y: number): number {
  return ORIGIN.elevationM + toMetres(y);
}

export function placeOf(latitude: number, longitude: number, elevationM: number): Point {
  return [
    toUnits((longitude - ORIGIN.longitude) * METRES_PER_DEGREE.longitude),
    heightOfElevation(elevationM),
    -toUnits((latitude - ORIGIN.latitude) * METRES_PER_DEGREE.latitude),
  ];
}
