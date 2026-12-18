import type { Point } from '../../../ids';
import { GEAR_SEGMENTS } from '../../../model/layout';

export const CABIN_SHIFT_M = -0.25;
export const SEATS: readonly Point[] = [
  [1.8, 0, -0.28],
  [0.95, 0, -0.3],
  [0.95, 0, 0.3],
  [0.05, 0, -0.3],
  [0.05, 0, 0.3],
];
export const HEADREST = { back: 0.36, y: 0.4, height: 0.15 } as const;
export const MAIN_SPAT: Point = [0.25, 0.145, 0.078];
export const SPAT_LIFT_M = 0.05;

const LABEL_GAP_M = 0.05;
const CABIN_WINDOW_X = 1.0;
const CABIN_WINDOW_Y = 0.25;
const CABIN_WINDOW_Z = 0.69;

function headrestTop([x, , z]: Point): Point {
  return [x + CABIN_SHIFT_M - HEADREST.back, HEADREST.y + HEADREST.height / 2 + LABEL_GAP_M, z];
}

export const PILOT_HEADREST: Point = headrestTop(SEATS[0]);
export const PASSENGER_HEADREST: Point = headrestTop(SEATS[2]);
export const CABIN_WINDOW: Point = [CABIN_WINDOW_X, CABIN_WINDOW_Y, CABIN_WINDOW_Z];

const [wheelX, wheelY, wheelZ] = GEAR_SEGMENTS[2].to;
export const MAIN_WHEEL_SIDE: Point = [
  wheelX,
  wheelY + SPAT_LIFT_M,
  wheelZ + MAIN_SPAT[2] + LABEL_GAP_M,
];
