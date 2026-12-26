import { clamp, toRadians } from '@core/math';
import type { HeightId } from '../ids';
import { EARTH_RADIUS_KM, GEO_HEIGHT_KM, ORBIT_HEIGHT_KM, lightMs } from './scale';

export const LOWEST_ELEVATION_DEG = 25;

export const HEIGHT_RANGE = { min: ORBIT_HEIGHT_KM, max: GEO_HEIGHT_KM } as const;

export const HEIGHT_SLIDER = { min: 0, max: 100, step: 1 } as const;

export const HEIGHTS: Readonly<Record<HeightId, number>> = {
  low: HEIGHT_RANGE.min,
  middle: 1200,
  far: HEIGHT_RANGE.max,
};

interface Rounding {
  readonly belowKm: number;
  readonly toKm: number;
}

const ROUNDINGS: readonly Rounding[] = [
  { belowKm: 1000, toKm: 10 },
  { belowKm: 10_000, toKm: 50 },
  { belowKm: Infinity, toKm: 100 },
];

export function groundAngleRad(heightKm: number): number {
  const lowest = toRadians(LOWEST_ELEVATION_DEG);
  const reach = (EARTH_RADIUS_KM * Math.cos(lowest)) / (EARTH_RADIUS_KM + heightKm);
  return Math.acos(reach) - lowest;
}

export function acrossKm(heightKm: number): number {
  return 2 * groundAngleRad(heightKm) * EARTH_RADIUS_KM;
}

export function earthShare(heightKm: number): number {
  return (1 - Math.cos(groundAngleRad(heightKm))) / 2;
}

export function fewest(heightKm: number): number {
  return Math.ceil(1 / earthShare(heightKm));
}

export function upDownMs(heightKm: number): number {
  return lightMs(2 * heightKm);
}

function rounded(heightKm: number): number {
  const { toKm } = ROUNDINGS.find(({ belowKm }) => heightKm < belowKm) ?? ROUNDINGS[0];
  return Math.round(heightKm / toKm) * toKm;
}

export function heightAt(position: number): number {
  const share = clamp(position / HEIGHT_SLIDER.max, 0, 1);
  if (share === 1) return HEIGHT_RANGE.max;
  return rounded(HEIGHT_RANGE.min * (HEIGHT_RANGE.max / HEIGHT_RANGE.min) ** share);
}

export function positionOf(heightKm: number): number {
  const { min, max } = HEIGHT_RANGE;
  return HEIGHT_SLIDER.max * (Math.log(heightKm / min) / Math.log(max / min));
}
