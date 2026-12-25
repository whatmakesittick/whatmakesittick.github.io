import { smoothstep } from '@core/math';
import type { BurstReading, PulseReading, RunId, WaveKind } from '../ids';
import { DAYS_PER_MONTH } from './calendar';
import { EAST_EDGE_E, KM_PER_DEGREE, WEST_EDGE_E } from './scale';

const SECONDS_PER_DAY = 86_400;
const METRES_PER_KM = 1000;
const ROSSBY_SLOWER = 3;

export const KELVIN_SPEED_MS = 2.7;
export const KELVIN_DEG_PER_MONTH =
  (KELVIN_SPEED_MS * SECONDS_PER_DAY * DAYS_PER_MONTH) / (KM_PER_DEGREE * METRES_PER_KM);
export const ROSSBY_DEG_PER_MONTH = KELVIN_DEG_PER_MONTH / ROSSBY_SLOWER;

export const PULSE_HALF_WIDTH_DEG = 17;
export const BURST_HALF_WIDTH_DEG = 10;
export const BURST_HALF_LENGTH_MONTHS = 0.3;
export const BURST_PEAK_MS = 6.5;

export const PULSE_COUNT = 8;
export const FLOAT_HOMES_E: readonly number[] = [172, 184, 196, 208, 220, 232, 244, 256, 268];
const FLOAT_DRIFT_DEG = 2.4;
const FULL_PULSE_M = 25;
const LEAST_LABELLED_M = 5;

const DECAY_AT_FIVE_DEG = 0.3;
const FIVE_DEG = 5;
const KELVIN_DECAY = Math.log(DECAY_AT_FIVE_DEG) / FIVE_DEG ** 2;
const ROSSBY = { peakLat: 4, atEquator: 0.6, gone: 11 } as const;

export interface Burst {
  readonly month: number;
  readonly lonE: number;
}

export interface Pulse {
  readonly kind: WaveKind;
  readonly bornMonth: number;
  readonly bornE: number;
  readonly amplitudeM: number;
}

export const SERIES_BURSTS: readonly Burst[] = [
  { month: 2.25, lonE: 165 },
  { month: 3.35, lonE: 170 },
  { month: 4.9, lonE: 176 },
  { month: 7.7, lonE: 188 },
];

export const ONE_WAVE_SPAN = { start: 1.9, end: 4.6 } as const;

const SERIES_PUSH_M: readonly number[] = [24, 27, 30, 26];

function kelvinFrom({ month, lonE }: Burst, amplitudeM: number): Pulse {
  return { kind: 'kelvin', bornMonth: month, bornE: lonE, amplitudeM };
}

const SERIES_PULSES: readonly Pulse[] = [
  ...SERIES_BURSTS.map((burst, index) => kelvinFrom(burst, SERIES_PUSH_M[index])),
  { kind: 'rossby', bornMonth: 7.7, bornE: 185, amplitudeM: -9 },
  { kind: 'kelvin', bornMonth: 10.9, bornE: 124, amplitudeM: -18 },
  { kind: 'rossby', bornMonth: 10.4, bornE: 200, amplitudeM: -9 },
  { kind: 'kelvin', bornMonth: 14, bornE: 124, amplitudeM: -15 },
];

const FIRST_BURST = SERIES_BURSTS[0];
const NO_BURSTS: readonly Burst[] = [];
const NO_PULSES: readonly Pulse[] = [];

const BURSTS: Readonly<Record<RunId, readonly Burst[]>> = {
  event: SERIES_BURSTS,
  oneWave: [FIRST_BURST],
  normal: NO_BURSTS,
  laNina: NO_BURSTS,
  wind: NO_BURSTS,
};

export const PULSES: Readonly<Record<RunId, readonly Pulse[]>> = {
  event: SERIES_PULSES,
  oneWave: [kelvinFrom(FIRST_BURST, FULL_PULSE_M)],
  normal: NO_PULSES,
  laNina: NO_PULSES,
  wind: NO_PULSES,
};

export function bump(offset: number): number {
  return Math.abs(offset) < 1 ? (1 + Math.cos(Math.PI * offset)) / 2 : 0;
}

function speedOf(kind: WaveKind): number {
  return kind === 'kelvin' ? KELVIN_DEG_PER_MONTH : -ROSSBY_DEG_PER_MONTH;
}

export function pulseLon({ kind, bornMonth, bornE }: Pulse, month: number): number {
  return bornE + speedOf(kind) * Math.max(month - bornMonth, 0);
}

export function pulseAmplitude({ bornMonth, amplitudeM }: Pulse, month: number): number {
  const from = bornMonth - BURST_HALF_LENGTH_MONTHS;
  return amplitudeM * smoothstep(month, from, bornMonth + BURST_HALF_LENGTH_MONTHS);
}

export function pulseArrival({ kind, bornMonth, bornE }: Pulse, lonE: number): number {
  return bornMonth + (lonE - bornE) / speedOf(kind);
}

export function pulseShape(reading: PulseReading, lonE: number): number {
  return reading.amplitudeM * bump((lonE - reading.lonE) / PULSE_HALF_WIDTH_DEG);
}

export function leadPulse(pulses: readonly PulseReading[], kind: WaveKind): PulseReading | null {
  const found = pulses.find(
    (pulse) =>
      pulse.kind === kind &&
      Math.abs(pulse.amplitudeM) >= LEAST_LABELLED_M &&
      pulse.lonE > WEST_EDGE_E &&
      pulse.lonE < EAST_EDGE_E,
  );
  return found ?? null;
}

export function createPulses(): PulseReading[] {
  return Array.from({ length: PULSE_COUNT }, () => ({ kind: 'kelvin', lonE: 0, amplitudeM: 0 }));
}

export function writePulses(target: PulseReading[], run: RunId, month: number): void {
  target.forEach((reading, index) => {
    const pulse = PULSES[run][index];
    reading.kind = pulse?.kind ?? 'kelvin';
    reading.lonE = pulse ? pulseLon(pulse, month) : EAST_EDGE_E;
    reading.amplitudeM = pulse ? pulseAmplitude(pulse, month) : 0;
  });
}

export function writeBurst(target: BurstReading, run: RunId, month: number): void {
  target.strength = 0;
  target.lonE = FIRST_BURST.lonE;
  BURSTS[run].forEach((burst) => {
    const strength = bump((month - burst.month) / BURST_HALF_LENGTH_MONTHS);
    if (strength <= target.strength) return;
    target.strength = strength;
    target.lonE = burst.lonE;
  });
}

export function burstWind({ lonE, strength }: BurstReading, atE: number): number {
  return BURST_PEAK_MS * strength * bump((atE - lonE) / BURST_HALF_WIDTH_DEG);
}

export function floatLon(homeE: number, run: RunId, month: number): number {
  const drift = PULSES[run]
    .filter(({ kind }) => kind === 'kelvin')
    .reduce((sum, pulse) => {
      if (homeE < pulse.bornE) return sum;
      const passes = pulseArrival(pulse, homeE);
      const half = PULSE_HALF_WIDTH_DEG / KELVIN_DEG_PER_MONTH;
      const share = smoothstep(month, passes - half, passes + half);
      return sum + (pulse.amplitudeM / FULL_PULSE_M) * share;
    }, 0);
  return homeE + FLOAT_DRIFT_DEG * drift;
}

export function kelvinAcross(latN: number): number {
  return Math.exp(KELVIN_DECAY * latN ** 2);
}

export function rossbyAcross(latN: number): number {
  const away = Math.abs(latN);
  const { peakLat, atEquator, gone } = ROSSBY;
  const rise = atEquator + (1 - atEquator) * smoothstep(away, 0, peakLat);
  return rise * (1 - smoothstep(away, peakLat, gone));
}
