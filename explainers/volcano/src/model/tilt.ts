import { minutesOfDay } from './clock';
import { valueAt } from './tables';
import type { Knot, Knots } from './tables';

export const LEVEL_URAD = 31;

const DAY_KNOTS: Knots = [
  [0, 0],
  [1, 3.3],
  [3, 8],
  [5, 12],
  [7, 15.2],
  [9, 18.3],
  [12, 21.4],
  [15, 25.3],
  [16, 27.3],
  [17, 24.7],
  [19, 28.1],
  [21, 28.6],
];

const EPISODE_KNOTS: Knots = [
  [-599, LEVEL_URAD],
  [0, LEVEL_URAD],
  [10, 30.7],
  [20, 30.1],
  [30, 29.3],
  [40, 28.1],
  [64, 25.2],
  [70, 24.5],
  [121, 20.1],
  [150, 18.1],
  [190, 15.6],
  [250, 12.3],
  [310, 9],
  [370, 6],
  [430, 3.2],
  [490, 0.7],
  [550, -1.4],
  [583, -2.4],
  [585, -2.4],
  [587, -2.5],
  [588, -2.5],
  [790, -0.5],
];

const TILT_KNOTS: Knots = [
  ...DAY_KNOTS.map(([day, tilt]): Knot => [minutesOfDay(day), tilt]),
  ...EPISODE_KNOTS,
];

export const LOWEST_URAD = Math.min(...TILT_KNOTS.map(([, tilt]) => tilt));

export function tiltAt(minutes: number): number {
  return valueAt(TILT_KNOTS, minutes);
}

export function fillAt(minutes: number): number {
  return (tiltAt(minutes) - LOWEST_URAD) / (LEVEL_URAD - LOWEST_URAD);
}
