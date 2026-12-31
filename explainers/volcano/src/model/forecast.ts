import { clamp } from '@core/math';
import { PAUSE_DAYS, minutesOfDay } from './clock';
import type { Span } from './clock';
import type { Knots } from './tables';
import { LEVEL_URAD, tiltAt } from './tilt';

export interface Forecast {
  readonly day: number;
  readonly started: boolean;
  readonly slope: number;
  readonly line: Knots;
  readonly from: number;
  readonly to: number;
}

export const FORECAST_RANGE = { min: 5, max: PAUSE_DAYS, step: 1 } as const;
export const DAY_RANGE = { min: 0, max: PAUSE_DAYS, step: 1 } as const;
export const START_BAND: Span = [0.85 * LEVEL_URAD, 1.05 * LEVEL_URAD];

const READINGS = 11;
const FIRST_READING = 1;
const LAST_READING = PAUSE_DAYS - 1;

function readingsUntil(day: number): Knots {
  const first = Math.max(FIRST_READING, day - READINGS + 1);
  return Array.from({ length: day - first + 1 }, (_, index) => {
    const at = first + index;
    return [at, tiltAt(minutesOfDay(at))];
  });
}

function meanOf(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function lastForecast(day: number): Omit<Forecast, 'started'> {
  const readings = readingsUntil(day);
  const [middleDay, middleTilt] = [0, 1].map((at) => meanOf(readings.map((knot) => knot[at])));
  const spread = meanOf(readings.map(([at]) => (at - middleDay) ** 2));
  const together = meanOf(readings.map(([at, tilt]) => (at - middleDay) * (tilt - middleTilt)));
  const slope = together / spread;
  const dayOf = (tilt: number): number => middleDay + (tilt - middleTilt) / slope;
  const tiltOn = (at: number): number => middleTilt + (at - middleDay) * slope;
  const [from, to] = START_BAND.map((tilt) => Math.max(day, dayOf(tilt)));
  const ends = [readings[0][0], to];
  return { day, slope, line: ends.map((at) => [at, tiltOn(at)]), from, to };
}

const FORECASTS = new Map<number, Omit<Forecast, 'started'>>();

export function forecastOn(day: number): Forecast | null {
  if (day < FORECAST_RANGE.min) return null;
  const seen = clamp(Math.floor(day), FORECAST_RANGE.min, LAST_READING);
  const forecast = FORECASTS.get(seen) ?? lastForecast(seen);
  FORECASTS.set(seen, forecast);
  return { ...forecast, started: day >= PAUSE_DAYS };
}
