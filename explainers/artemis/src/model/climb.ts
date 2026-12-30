import { pchip } from './curve';
import type { Curve, Row } from './curve';
import { MOMENTS } from './moments';

export const NEEDED_KMH = 26_600;

export const CLIMB: readonly Row[] = [
  [0, 0, 0, 0],
  [9, 0.18, 130, 0.01],
  [15, 0.55, 250, 0.05],
  [30, 2.6, 600, 0.6],
  [60, 9.6, 1290, 4],
  [71, 12.8, 1708, 7],
  [90, 22, 2800, 15],
  [110, 34, 4400, 32],
  [120, 41, 4900, 43],
  [129, 47.5, 5113, 55],
  [150, 61, 5500, 83],
  [198, 87, 7038, 163],
  [240, 102, 8700, 250],
  [300, 115, 11_700, 420],
  [370, 123.5, 16_451, 700],
  [400, 127, 19_200, 850],
  [440, 135, 23_800, 1085],
  [482, 155.7, 28_423, 1390],
  [494, 162.5, 28_502, 1481],
];

export const FALLBACK: readonly Row[] = [
  [129, 47.5, 5113, 55],
  [150, 60.9, 5400, 82],
  [200, 87.2, 6390, 158],
  [250, 106.1, 7740, 253],
  [300, 118.5, 9460, 369],
  [350, 125.3, 11_600, 512],
  [400, 127.2, 14_250, 687],
  [440, 125.6, 16_800, 856],
  [482, 120.5, 19_430, 1064],
  [494, 118.1, 19_460, 1128],
  [550, 98.8, 19_570, 1425],
  [600, 70.2, 19_750, 1693],
  [614, 60.3, 19_810, 1769],
];

const EARLY_LEAN: readonly Row[] = [
  [0, 0],
  [8, 0],
  [15, 4],
  [30, 16],
  [60, 38],
  [71, 42],
  [90, 47],
  [129, 60],
];

const LEAN = pchip([...EARLY_LEAN, [198, 74], [300, 84], [400, 87], [494, 88]]);
const KEPT_LEAN = pchip([...EARLY_LEAN, [200, 74], [300, 84], [400, 88], [494, 92], [614, 97]]);

export interface ClimbReading {
  readonly heightKm: number;
  readonly speedKmh: number;
  readonly downrangeKm: number;
}

type ClimbCurves = readonly [height: Curve, speed: Curve, downrange: Curve];

function curvesOf(rows: readonly Row[]): ClimbCurves {
  return [pchip(rows, 1), pchip(rows, 2), pchip(rows, 3)];
}

const PLANNED = curvesOf(CLIMB);
const HEAVY = curvesOf(FALLBACK);

export function climbAt(seconds: number, kept = false): ClimbReading {
  const [height, speed, downrange] = kept && seconds > MOMENTS.boosters ? HEAVY : PLANNED;
  return {
    heightKm: height(seconds),
    speedKmh: speed(seconds),
    downrangeKm: downrange(seconds),
  };
}

export function leanAt(seconds: number, kept = false): number {
  return (kept ? KEPT_LEAN : LEAN)(seconds);
}
