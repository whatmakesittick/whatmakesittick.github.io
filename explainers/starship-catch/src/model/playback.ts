import { inOrbit } from './phases';

export const SPEED_RANGE = { min: 0.1, max: 2, step: 0.05, default: 1 } as const;

export function rate(speed: number, phase = 0): number {
  return inOrbit(phase) ? Math.max(speed, SPEED_RANGE.default) : speed;
}
