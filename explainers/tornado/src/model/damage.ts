import { msOf } from './scale';

export const GUST_RANGE = { min: 90, max: 340, step: 5 } as const;
export const QUIET_GUST_KMH = 100;
export const WRECKED_GUST_KMH = 250;
const RISE_KMH_PER_S = 24;

export interface Degree {
  readonly degree: number;
  readonly kmh: number;
  readonly weakestKmh: number;
  readonly strongestKmh: number;
}

export const DEGREES: readonly Degree[] = [
  { degree: 1, kmh: 105, weakestKmh: 85, strongestKmh: 129 },
  { degree: 2, kmh: 127, weakestKmh: 101, strongestKmh: 156 },
  { degree: 3, kmh: 154, weakestKmh: 127, strongestKmh: 183 },
  { degree: 4, kmh: 156, weakestKmh: 130, strongestKmh: 187 },
  { degree: 5, kmh: 195, weakestKmh: 166, strongestKmh: 227 },
  { degree: 6, kmh: 196, weakestKmh: 167, strongestKmh: 229 },
  { degree: 7, kmh: 212, weakestKmh: 182, strongestKmh: 246 },
  { degree: 8, kmh: 245, weakestKmh: 204, strongestKmh: 286 },
  { degree: 9, kmh: 274, weakestKmh: 229, strongestKmh: 319 },
  { degree: 10, kmh: 322, weakestKmh: 266, strongestKmh: 354 },
];

const STEP_FROM_KMH = [105, 138, 179, 219, 267, 323] as const;

const AIR_KG_M3 = 1.225;
const KG_PER_M2_PER_PA = 1 / 9.81;

export function risenGust(gustKmh: number, seconds: number): number {
  return Math.min(GUST_RANGE.max, gustKmh + RISE_KMH_PER_S * seconds);
}

export function degreeOf(gustKmh: number): number {
  return DEGREES.filter(({ kmh }) => gustKmh >= kmh).length;
}

export function efStepOf(gustKmh: number): number | null {
  const passed = STEP_FROM_KMH.filter((from) => gustKmh >= from).length;
  return passed === 0 ? null : passed - 1;
}

export function pushPa(gustKmh: number): number {
  return (AIR_KG_M3 * msOf(gustKmh) ** 2) / 2;
}

export function pushKgPerM2(gustKmh: number): number {
  return pushPa(gustKmh) * KG_PER_M2_PER_PA;
}
