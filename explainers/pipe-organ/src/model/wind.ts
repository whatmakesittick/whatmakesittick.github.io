export const RESERVOIR_AREA_M2 = 0.6;
export const DEFAULT_WIND_MM = 70;
export const WIND_RANGE = { min: 60, max: 130, step: 5 } as const;

const PASCALS_PER_MM_WATER = 9.80665;
const KG_PER_M2_PER_MM = 1;
const AIR_DENSITY = 1.2;

export function pascals(windMm: number): number {
  return windMm * PASCALS_PER_MM_WATER;
}

export function loadKg(windMm: number): number {
  return windMm * KG_PER_M2_PER_MM * RESERVOIR_AREA_M2;
}

export function jetSpeed(windMm: number): number {
  return Math.sqrt((2 * pascals(windMm)) / AIR_DENSITY);
}
