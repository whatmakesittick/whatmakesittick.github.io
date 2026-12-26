import { toDegrees, toRadians } from '@core/math';
import type { AntennasId } from '../ids';
import { DISH } from './layout';
import { LIGHT_KM_PER_MS } from './scale';

const DOWNLINK_GHZ = 11.7;
const MM_PER_KM = 1e6;
const PS_PER_MS = 1e9;
const HALF_POWER_FACTOR = 0.886;
const NEAREST = 0.6;

const LIGHT_MM_PER_PS = (LIGHT_KM_PER_MS * MM_PER_KM) / PS_PER_MS;
const PS_PER_WAVE = 1000 / DOWNLINK_GHZ;

export const WAVELENGTH_MM = LIGHT_MM_PER_PS * PS_PER_WAVE;
export const SPACING_MM = WAVELENGTH_MM / 2;

export const AIM_RANGE = { min: -55, max: 55, step: 5 } as const;

export const SOURCE_COUNTS: Readonly<Record<AntennasId, number>> = { one: 1, few: 4, many: 16 };

export interface WaveReading {
  readonly amplitude: number;
  readonly phase: number;
}

export function delayPs(aimDeg: number): number {
  return (SPACING_MM * Math.abs(Math.sin(toRadians(aimDeg)))) / LIGHT_MM_PER_PS;
}

export function beamWidthDeg(aimDeg: number): number {
  const seenLength = DISH.lengthMm * strengthShare(aimDeg);
  return toDegrees((HALF_POWER_FACTOR * WAVELENGTH_MM) / seenLength);
}

export function strengthShare(aimDeg: number): number {
  return Math.cos(toRadians(aimDeg));
}

function sourceX(index: number, count: number): number {
  return index - (count - 1) / 2;
}

export function waveAt(x: number, y: number, aimDeg: number, count: number): WaveReading {
  if (y <= 0) return { amplitude: 0, phase: 0 };
  const lean = Math.sin(toRadians(aimDeg));
  let real = 0;
  let imaginary = 0;
  for (let index = 0; index < count; index += 1) {
    const source = sourceX(index, count);
    const distance = Math.hypot(x - source, y);
    const weight = Math.sqrt(y / distance) / Math.sqrt(Math.max(distance, NEAREST));
    const phase = Math.PI * (distance + source * lean);
    real += weight * Math.cos(phase);
    imaginary += weight * Math.sin(phase);
  }
  return { amplitude: Math.hypot(real, imaginary), phase: Math.atan2(imaginary, real) };
}
