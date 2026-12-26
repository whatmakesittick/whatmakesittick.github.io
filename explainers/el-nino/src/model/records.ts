import { clampedCurve, periodicCurve } from '@core/rig/curve';
import type { Key } from '@core/rig/curve';
import { MONTHS_PER_YEAR } from './calendar';

type Monthly = readonly number[];

export const NORMAL_BOX_C: Monthly = [
  26.54, 26.75, 27.29, 27.82, 27.94, 27.73, 27.3, 26.86, 26.72, 26.72, 26.71, 26.6,
];

export const EVENT_ANOMALY_C: Monthly = [
  -0.53, -0.37, -0.25, 0.16, 0.64, 1.09, 1.56, 1.89, 2.13, 2.36, 2.41, 2.29, 2.38, 2.03, 1.34, 0.78,
  0.57, -0.39, -0.99, -1.28, -1.26, -1.46, -1.46, -1.69,
];

export const EVENT_HEAT_C: Monthly = [
  0.56, 1, 1.17, 2.17, 2.01, 2.25, 1.83, 1.79, 2.38, 2.56, 2.3, 1.02, 0, -0.38, -0.61, -1.06, -1.75,
  -2.16, -2.29, -2.46, -2.15, -2.35, -2.33, -2.18,
];

const MODEL_LA_NINA_ANOMALY_C: Monthly = [
  0, -0.05, -0.1, -0.15, -0.25, -0.39, -0.99, -1.28, -1.26, -1.46, -1.46, -1.69, -1.6, -1.4, -1.1,
  -0.8, -0.5, -0.3, -0.15, -0.05, 0, 0, 0, 0,
];

const MODEL_LA_NINA_HEAT_C: Monthly = [
  0, -0.3, -0.7, -1.2, -1.75, -2.16, -2.29, -2.46, -2.15, -2.35, -2.33, -2.18, -1.7, -1.2, -0.8,
  -0.5, -0.25, -0.1, 0, 0, 0, 0, 0, 0,
];

const MODEL_EVENT_TRADE_MS: Monthly = [
  5.5, 5.3, 4.9, 4.5, 4, 3.4, 2.8, 2.5, 2.3, 2.1, 2, 2.1, 2.3, 2.6, 3, 3.4, 4, 6.2, 6.5, 6.6, 6.6,
  6.7, 6.7, 6.7,
];

const MODEL_LA_NINA_TRADE_MS: Monthly = [
  6, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.7, 6.7, 6.7, 6.7, 6.6, 6.5, 6.4, 6.3, 6.2, 6.1, 6, 6, 6,
  6, 6, 6,
];

const MODEL_EVENT_WEST_RISE_M: Monthly = [
  0, 2, 6, 11, 16, 21, 25, 29, 32, 34, 35, 35, 36, 38, 40, 40, 36, 26, 14, 4, -4, -8, -10, -10,
];

const MODEL_LA_NINA_WEST_RISE_M: Monthly = [
  0, 0, -1, -3, -5, -7, -8, -9, -10, -10, -10, -10, -9, -8, -7, -5, -4, -3, -2, -1, 0, 0, 0, 0,
];

const MODEL_EVENT_FISH: Monthly = [
  1, 1, 1, 0.95, 0.85, 0.7, 0.55, 0.45, 0.36, 0.3, 0.25, 0.2, 0.17, 0.15, 0.14, 0.13, 0.13, 0.13,
  0.13, 0.13, 0.14, 0.17, 0.21, 0.26,
];

const MID_MONTH = 0.5;

function midMonthKeys(values: Monthly): readonly Key<number>[] {
  return values.map((value, index) => [index + MID_MONTH, value]);
}

function curveOf(values: Monthly): (month: number) => number {
  const keys = midMonthKeys(values);
  return (month) => clampedCurve(keys, month);
}

const NORMAL_KEYS = midMonthKeys(NORMAL_BOX_C);

export function normalBoxAt(month: number): number {
  return periodicCurve(NORMAL_KEYS, MONTHS_PER_YEAR, month);
}

export interface YearRecord {
  anomalyC(month: number): number;
  heatC(month: number): number;
  tradeMs(month: number): number;
  westRiseM(month: number): number;
  fish(month: number): number;
}

const FULL_STOCK = 1;

export const EVENT_RECORD: YearRecord = {
  anomalyC: curveOf(EVENT_ANOMALY_C),
  heatC: curveOf(EVENT_HEAT_C),
  tradeMs: curveOf(MODEL_EVENT_TRADE_MS),
  westRiseM: curveOf(MODEL_EVENT_WEST_RISE_M),
  fish: curveOf(MODEL_EVENT_FISH),
};

export const LA_NINA_RECORD: YearRecord = {
  anomalyC: curveOf(MODEL_LA_NINA_ANOMALY_C),
  heatC: curveOf(MODEL_LA_NINA_HEAT_C),
  tradeMs: curveOf(MODEL_LA_NINA_TRADE_MS),
  westRiseM: curveOf(MODEL_LA_NINA_WEST_RISE_M),
  fish: () => FULL_STOCK,
};
