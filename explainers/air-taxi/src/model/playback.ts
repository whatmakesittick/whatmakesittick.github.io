import { SECONDS_PER_MINUTE } from './scale';

export const SPEED_RANGE = { min: 0.25, max: 2, step: 0.25, default: 1 } as const;

const CLOCK_EPSILON_S = 1e-6;

export interface ClockParts {
  minutes: number;
  seconds: number;
}

export function rate(speed: number): number {
  return speed;
}

export function clockParts(clockSeconds: number): ClockParts {
  const whole = Math.floor(Math.max(0, clockSeconds) + CLOCK_EPSILON_S);
  return { minutes: Math.floor(whole / SECONDS_PER_MINUTE), seconds: whole % SECONDS_PER_MINUTE };
}
