import type { RecordId } from '../ids';
import { GRAVITY, KMH_PER_MS } from './scale';

export const TOWER_M = 330;
export const LAUNCH_RANGE = { min: 20, max: 107, step: 1 } as const;

export const RECORDS: Readonly<Record<RecordId, number>> = {
  episode42: 395,
  episode43: 538,
  iki1959: 580,
};

export function heightOf(speedMs: number): number {
  return speedMs ** 2 / (2 * GRAVITY);
}

export function speedOf(heightM: number): number {
  return Math.sqrt(2 * GRAVITY * heightM);
}

export function airSeconds(speedMs: number): number {
  return (2 * speedMs) / GRAVITY;
}

export function towersOf(heightM: number): number {
  return heightM / TOWER_M;
}

export function kmhOf(speedMs: number): number {
  return speedMs * KMH_PER_MS;
}
