import { clamp, lerp } from '@core/math';

export const WEST_EDGE_E = 120;
export const EAST_EDGE_E = 280;
export const OCEAN_WIDTH_DEG = EAST_EDGE_E - WEST_EDGE_E;
export const HALF_WIDTH = 12;
export const KM_PER_DEGREE = 111.32;

const MIDDLE_E = (WEST_EDGE_E + EAST_EDGE_E) / 2;
const UNITS_PER_DEGREE_EAST = (2 * HALF_WIDTH) / OCEAN_WIDTH_DEG;
const UNITS_PER_DEGREE_NORTH = 0.4;

export const KM_PER_UNIT = KM_PER_DEGREE / UNITS_PER_DEGREE_EAST;

export const UPPER_DEPTH_M = 250;
export const OCEAN_DEPTH_M = 4000;
export const UPPER_HEIGHT = 3.75;
export const DEEP_HEIGHT = 1.25;
export const OCEAN_HEIGHT = UPPER_HEIGHT + DEEP_HEIGHT;

export const UNITS_PER_LAYER_METRE = UPPER_HEIGHT / UPPER_DEPTH_M;
export const LEVEL_STRETCH = 80;

const CM_PER_METRE = 100;
const METRES_PER_KM = 1000;
const UNITS_PER_LEVEL_CM = (UNITS_PER_LAYER_METRE * LEVEL_STRETCH) / CM_PER_METRE;

export const SKY_TOP_KM = 17;
const UNITS_PER_SKY_KM = 0.32;
export const SKY_HEIGHT = SKY_TOP_KM * UNITS_PER_SKY_KM;

export const TRUE_OCEAN_SCALE = OCEAN_DEPTH_M / METRES_PER_KM / KM_PER_UNIT / OCEAN_HEIGHT;
export const TRUE_SKY_SCALE = 1 / KM_PER_UNIT / UNITS_PER_SKY_KM;

export const DEGREES_PER_SAMPLE = 2.5;
export const SAMPLE_COUNT = OCEAN_WIDTH_DEG / DEGREES_PER_SAMPLE + 1;

export function lonToX(lonE: number): number {
  return (lonE - MIDDLE_E) * UNITS_PER_DEGREE_EAST;
}

export function xToLon(x: number): number {
  return MIDDLE_E + x / UNITS_PER_DEGREE_EAST;
}

export function latToZ(latN: number): number {
  return -latN * UNITS_PER_DEGREE_NORTH;
}

export function zToLat(z: number): number {
  return -z / UNITS_PER_DEGREE_NORTH;
}

export function depthToY(metres: number): number {
  if (metres <= UPPER_DEPTH_M) return -metres * UNITS_PER_LAYER_METRE;
  const share = (metres - UPPER_DEPTH_M) / (OCEAN_DEPTH_M - UPPER_DEPTH_M);
  return -UPPER_HEIGHT - share * DEEP_HEIGHT;
}

export function levelToY(centimetres: number): number {
  return centimetres * UNITS_PER_LEVEL_CM;
}

export function altitudeToY(kilometres: number): number {
  return kilometres * UNITS_PER_SKY_KM;
}

export function flattenedScale(trueScale: number, flatten: number): number {
  return trueScale ** clamp(flatten, 0, 1);
}

export function sampleLon(index: number): number {
  return WEST_EDGE_E + index * DEGREES_PER_SAMPLE;
}

export const SAMPLE_LONS: readonly number[] = Array.from({ length: SAMPLE_COUNT }, (_, index) =>
  sampleLon(index),
);

export function sampleAt(values: ArrayLike<number>, lonE: number): number {
  const place = clamp((lonE - WEST_EDGE_E) / DEGREES_PER_SAMPLE, 0, SAMPLE_COUNT - 1);
  const from = Math.min(Math.floor(place), SAMPLE_COUNT - 2);
  return lerp(values[from], values[from + 1], place - from);
}
