import { toRadians } from '@core/math';
import type { SunReading } from '../ids';
import { towardsBearing } from './scale';
import { smoothCurve } from './tables';

const ELEVATION = smoothCurve([
  [0, 52.7],
  [22, 48.7],
  [36, 46.2],
  [48, 44],
  [59, 41.9],
  [66, 40.6],
]);

const AZIMUTH = smoothCurve([
  [0, 251.6],
  [22, 256.6],
  [36, 259.5],
  [48, 261.9],
  [59, 263.9],
  [66, 265.2],
]);

export function sunAt(minutes: number): SunReading {
  const [elevationDeg, azimuthDeg] = [ELEVATION(minutes), AZIMUTH(minutes)];
  const [x, z] = towardsBearing(azimuthDeg);
  const flat = Math.cos(toRadians(elevationDeg));
  return {
    elevationDeg,
    azimuthDeg,
    direction: [x * flat, Math.sin(toRadians(elevationDeg)), z * flat],
  };
}
