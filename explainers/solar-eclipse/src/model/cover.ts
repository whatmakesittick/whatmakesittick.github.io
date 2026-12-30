import { clamp } from '@core/math';
import { TWILIGHT } from './scale';

const EDGE_LOSS = 0.5;
const EDGE_POWER = 5;

export function coveredShare(ratio: number, separation: number): number {
  if (separation >= 1 + ratio) return 0;
  if (separation <= Math.abs(1 - ratio)) return Math.min(1, ratio * ratio);
  const sunSide = (separation ** 2 + 1 - ratio ** 2) / (2 * separation);
  const moonSide = (separation ** 2 + ratio ** 2 - 1) / (2 * separation * ratio);
  const kite =
    (1 + ratio - separation) *
    (separation + 1 - ratio) *
    (separation - 1 + ratio) *
    (separation + 1 + ratio);
  const lens =
    Math.acos(clamp(sunSide, -1, 1)) +
    ratio ** 2 * Math.acos(clamp(moonSide, -1, 1)) -
    0.5 * Math.sqrt(Math.max(kite, 0));
  return clamp(lens / Math.PI, 0, 1);
}

export function lightLeft(covered: number): number {
  const open = 1 - covered;
  return open * (1 - EDGE_LOSS * covered ** EDGE_POWER);
}

export function daylight(covered: number): number {
  return Math.max(lightLeft(covered), TWILIGHT);
}
