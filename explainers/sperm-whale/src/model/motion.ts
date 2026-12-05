import { FULL_TURN, toRadians } from '@core/math';

export const STROKE_PERIOD_S = 5.1;
export const STROKE_BURST_PERIOD_SCALE = 0.7;
export const ROCK_PITCH_DEG = 4.5;
export const HEAVE_AMPLITUDE_M = 0.15;
export const HEAVE_LEAD_DEG = 78;
export const SURGE_AMPLITUDE_M = 0.06;
export const SURGE_PULSES_PER_STROKE = 2;

export interface Rocking {
  pitchRad: number;
  heaveM: number;
  surgeM: number;
}

export function rockingAt(strokePhase: number, amplitude: number): Rocking {
  const angle = FULL_TURN * strokePhase;
  return {
    pitchRad: amplitude * toRadians(ROCK_PITCH_DEG) * Math.cos(angle),
    heaveM: amplitude * HEAVE_AMPLITUDE_M * Math.cos(angle + toRadians(HEAVE_LEAD_DEG)),
    surgeM: amplitude * SURGE_AMPLITUDE_M * Math.cos(SURGE_PULSES_PER_STROKE * angle),
  };
}
