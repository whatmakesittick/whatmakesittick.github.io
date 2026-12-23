import { wrapInto } from '@core/math';

export const CYCLE_UNITS = 1000;
export const DEFAULT_DISPLAY_CYCLE_SECONDS = 150;

export const SPEED_RANGE = { min: 1, max: 4, step: 1, default: 3 } as const;

export function speedFactor(speed: number): number {
  return 2 ** (speed - SPEED_RANGE.default);
}

export function displayCycleSeconds(speed: number): number {
  return DEFAULT_DISPLAY_CYCLE_SECONDS / speedFactor(speed);
}

export function unitsPerSecond(speed: number): number {
  return CYCLE_UNITS / displayCycleSeconds(speed);
}

export function wrapUnits(units: number): number {
  return wrapInto(units, CYCLE_UNITS);
}
