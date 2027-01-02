import { FULL_TURN } from '@core/math';
import type { RingReading, SwirlKindId } from '../ids';
import { DAY_BASE_M } from './storm';
import { smoothCurve } from './tables';

const MEASURED = { speedMs: 62, radiusM: 230 } as const;

export const CIRCULATION = MEASURED.speedMs * MEASURED.radiusM;

export const RING_RANGE = { min: MEASURED.radiusM, max: 1000, step: 10 } as const;

export const SWIRL_RANGE = { min: 0, max: 100, step: 1 } as const;
export const DAY_SWIRL = 45;

const SWIRL_KINDS = { hollow: 30, several: 62 } as const;
const SEVERAL = 4;

export function ringOfSlider(slider: number): number {
  return RING_RANGE.min + RING_RANGE.max - slider;
}

export function ringAt(radiusM: number): RingReading {
  const speedMs = CIRCULATION / radiusM;
  return {
    radiusM,
    speedMs,
    highM: DAY_BASE_M * (MEASURED.radiusM / radiusM) ** 2,
    turnSeconds: (FULL_TURN * radiusM) / speedMs,
  };
}

export function windAround(awayM: number, strongestM: number, windMs: number): number {
  return (windMs * 2 * awayM * strongestM) / (awayM ** 2 + strongestM ** 2);
}

export interface SwirlShape {
  readonly foot: number;
  readonly head: number;
  readonly ring: number;
  readonly hollow: number;
  readonly sinking: number;
  readonly split: number;
  readonly vortices: number;
}

export const DAY_HOLLOW = { hollow: 0.55, sinking: 0.6 } as const;

const FOOT = smoothCurve([
  [0, 0.4],
  [22, 0.55],
  [DAY_SWIRL, 1],
  [68, 1.7],
  [100, 2.6],
]);

const TOP = smoothCurve([
  [0, 0.45],
  [22, 0.6],
  [DAY_SWIRL, 1],
  [100, 1.2],
]);

const RING = smoothCurve([
  [0, 0.6],
  [DAY_SWIRL, 1],
  [100, 1.9],
]);

const HOLLOW = smoothCurve([
  [0, 0],
  [18, 0.04],
  [DAY_SWIRL, DAY_HOLLOW.hollow],
  [68, 0.85],
  [100, 0.9],
]);

const SINKING = smoothCurve([
  [0, 0],
  [18, 0.03],
  [DAY_SWIRL, DAY_HOLLOW.sinking],
  [66, 1],
  [100, 1],
]);

const SPLIT = smoothCurve([
  [56, 0],
  [62, 0.25],
  [70, 0.6],
  [82, 0.85],
  [100, 1],
]);

export function swirlKindOf(swirl: number): SwirlKindId {
  if (swirl < SWIRL_KINDS.hollow) return 'thin';
  return swirl < SWIRL_KINDS.several ? 'hollow' : 'several';
}

export function swirlShape(swirl: number): SwirlShape {
  const split = SPLIT(swirl);
  return {
    foot: FOOT(swirl),
    head: TOP(swirl),
    ring: RING(swirl),
    hollow: HOLLOW(swirl),
    sinking: SINKING(swirl),
    split,
    vortices: split > 0 ? SEVERAL : 1,
  };
}
