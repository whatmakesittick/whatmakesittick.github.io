import type { Plan } from '../ids';
import { smoothCurve } from './tables';
import type { Curve } from './tables';

export type MinuteRow = readonly [
  minute: number,
  footM: number,
  topM: number,
  ringM: number,
  windMs: number,
];

export const MINUTE_TABLE: readonly MinuteRow[] = [
  [0, 0, 0, 4000, 10],
  [12, 0, 0, 4000, 10],
  [18, 0, 0, 2000, 11],
  [22, 0, 0, 900, 30],
  [24.717, 0, 300, 800, 35],
  [26.5, 0, 400, 750, 39],
  [30, 0, 400, 680, 44],
  [32.55, 0, 350, 640, 47],
  [35.967, 70, 450, 600, 47],
  [38.5, 90, 550, 500, 50],
  [39.967, 120, 600, 440, 55],
  [41.433, 155, 580, 400, 60],
  [44.833, 180, 550, 460, 62],
  [47, 200, 500, 520, 52],
  [48, 200, 480, 500, 52],
  [51, 130, 380, 420, 46],
  [54, 90, 280, 350, 40],
  [57, 50, 180, 250, 33],
  [59.117, 25, 110, 200, 28],
  [60, 0, 0, 0, 0],
];

const LANDS_AT = 35.967;
const GONE_AT = 60;
export const CALM_MS = 8;

function columnOf(column: 1 | 2 | 3 | 4): Curve {
  return smoothCurve(MINUTE_TABLE.map((row) => [row[0], row[column]]));
}

const HEAD_M = columnOf(2);
const RING_M = columnOf(3);
const WIND_MS = columnOf(4);

const FOOT_M = smoothCurve([
  [22, 60],
  [26.5, 60],
  [32.55, 30],
  ...MINUTE_TABLE.filter(([minute]) => minute >= LANDS_AT && minute < GONE_AT).map(
    ([minute, footM]) => [minute, footM] as const,
  ),
  [GONE_AT, 12],
]);

const REACH = smoothCurve([
  [22, 0],
  [24.717, 0.08],
  [26.5, 0.596],
  [30, 0.4],
  [32.55, 0.74],
  [33.9, 0.1],
  [34.9, 0.35],
  [LANDS_AT, 1],
  [GONE_AT, 1],
]);

const BODY = smoothCurve([
  [23.6, 0],
  [24.717, 1],
  [33, 1],
  [33.9, 0.3],
  [34.9, 1],
  [59.117, 1],
  [GONE_AT, 0],
]);

const ROPE = smoothCurve([
  [30, 0],
  [32.55, 0.5],
  [33.9, 0],
  [50, 0],
  [54, 0.45],
  [57, 0.8],
  [59.117, 1],
]);

const TORN = smoothCurve([
  [24, 0.9],
  [35.967, 0.75],
  [41.433, 0.55],
  [48, 0.7],
  [57, 0.25],
]);

const DUST = smoothCurve([
  [22, 0],
  [24, 0.08],
  [35.967, 0.15],
  [44.833, 0.25],
  [46, 0.6],
  [47, 1],
  [48.5, 0.9],
  [51, 0.35],
  [57, 0.12],
  [GONE_AT, 0],
]);

const RAIN_WRAP = smoothCurve([
  [35.967, 0.15],
  [39.967, 0.55],
  [44.833, 1],
  [48, 0.8],
  [51, 0.3],
  [54, 0],
]);

const FOOT_X = smoothCurve([
  [22, -60],
  [35.967, -110],
  [48, -150],
  [52, -220],
  [57, -380],
  [GONE_AT, -480],
]);

const FOOT_Z = smoothCurve([
  [22, 0],
  [35.967, -90],
  [38.5, 90],
  [41.433, 130],
  [44, 110],
  [46, -60],
  [48, -20],
  [52, 120],
  [57, 330],
  [GONE_AT, 430],
]);

const BEND_X = smoothCurve([
  [35.967, 20],
  [48, 40],
  [52, 60],
  [57, 170],
  [GONE_AT, 280],
]);

const BEND_Z = smoothCurve([
  [35.967, -20],
  [48, -20],
  [52, -40],
  [57, -120],
  [GONE_AT, -200],
]);

const COOL = smoothCurve([
  [0, 0.35],
  [18, 0.45],
  [22, 0.55],
  [46, 0.6],
  [51, 0.8],
  [54, 1],
]);

const WARM = smoothCurve([
  [51, 1],
  [54, 0.6],
  [59, 0.25],
]);

export interface Measured {
  readonly footM: number;
  readonly headM: number;
  readonly ringM: number;
  readonly windMs: number;
}

export interface Motion {
  readonly reach: number;
  readonly body: number;
  readonly rope: number;
  readonly torn: number;
  readonly dust: number;
  readonly rainWrap: number;
  readonly foot: Plan;
  readonly bend: Plan;
}

export function measuredAt(minutes: number): Measured {
  return {
    footM: FOOT_M(minutes),
    headM: HEAD_M(minutes),
    ringM: RING_M(minutes),
    windMs: Math.max(WIND_MS(minutes), CALM_MS),
  };
}

export function motionAt(minutes: number): Motion {
  return {
    reach: REACH(minutes),
    body: BODY(minutes),
    rope: ROPE(minutes),
    torn: TORN(minutes),
    dust: DUST(minutes),
    rainWrap: RAIN_WRAP(minutes),
    foot: [FOOT_X(minutes), FOOT_Z(minutes)],
    bend: [BEND_X(minutes), BEND_Z(minutes)],
  };
}

export function flowAt(minutes: number): Readonly<Record<'warm' | 'cool', number>> {
  return { warm: WARM(minutes), cool: COOL(minutes) };
}
