import { toRadians } from '@core/math';
import type { Plan } from '../ids';

export const METRES_PER_KM = 1000;
export const KMH_PER_MS = 3.6;
export const HALF_TURN_DEG = 180;

export const PLACE = { latitude: 41.61, longitude: -104.25 } as const;

export function kmhOf(metresPerSecond: number): number {
  return metresPerSecond * KMH_PER_MS;
}

export function msOf(kilometresPerHour: number): number {
  return kilometresPerHour / KMH_PER_MS;
}

export function towardsBearing(bearingDeg: number): Plan {
  const turn = toRadians(bearingDeg);
  return [Math.sin(turn), -Math.cos(turn)];
}

export function planDistance([ax, az]: Plan, [bx, bz]: Plan): number {
  return Math.hypot(ax - bx, az - bz);
}

export function counterclockwiseAt(at: Plan, centre: Plan): Plan {
  const [x, z] = [at[0] - centre[0], at[1] - centre[1]];
  const away = Math.hypot(x, z) || 1;
  return [z / away, -x / away];
}
