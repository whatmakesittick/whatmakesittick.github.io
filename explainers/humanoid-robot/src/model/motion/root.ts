import { smoothstep, toRadians } from '@core/math';
import type { Key } from '@core/rig/curve';
import { SIDE_IDS } from '../../ids';
import type { GaitId, Point, RootTransform } from '../../ids';
import { ANKLE_HEIGHT, FOOTFALLS, STANCE_HALF_WIDTH } from '../layout';
import { CROUCH_KNEE_DEG, FIT_KEYS, HEEL_STRIKES, STEP_LENGTH_M, STEP_SECONDS } from '../phases';
import { footAt } from './feet';
import { easedKeys } from './keys';
import { HIP_HALF_SPAN_M, LEG_REACH_M, SHIN_M, THIGH_M } from './limbs';

export const WALK_HEIGHT_M: Readonly<Record<GaitId, number>> = { gen2: 0.88, flat: 0.86 };
export const STAND_HEIGHT_M = 0.905;
export const LEAN_RAD = toRadians(12);
export const CROUCH_BACK_M = -0.04;

const SWAY_M: Readonly<Record<GaitId, number>> = { gen2: 0.015, flat: 0.04 };
const STRIDE_SECONDS = 2 * STEP_SECONDS;
const SWAY_CENTRE_SECONDS = 0.1;
const WALK_SPEED = STEP_LENGTH_M / STEP_SECONDS;
const WALK_START_Z = (FOOTFALLS[0].ankle[2] + FOOTFALLS[1].ankle[2]) / 2;
const LAST_STRIKE_SECONDS = HEEL_STRIKES[HEEL_STRIKES.length - 1].lands;
const STATION_Z = FOOTFALLS[HEEL_STRIKES.length].ankle[2];
const BACK_Z = FOOTFALLS[FOOTFALLS.length - 1].ankle[2];
const FOOT_OFFSET_X = STANCE_HALF_WIDTH - HIP_HALF_SPAN_M;

function legSpan(kneeRad: number): number {
  return Math.sqrt(THIGH_M ** 2 + SHIN_M ** 2 + 2 * THIGH_M * SHIN_M * Math.cos(kneeRad));
}

export const CROUCH_HEIGHT_M =
  ANKLE_HEIGHT +
  Math.sqrt(legSpan(toRadians(CROUCH_KNEE_DEG)) ** 2 - FOOT_OFFSET_X ** 2 - CROUCH_BACK_M ** 2);

const LAST_WALK_Z = WALK_START_Z + WALK_SPEED * LAST_STRIKE_SECONDS;

const Z_KEYS: readonly Key<number>[] = [
  [FIT_KEYS.settleStart, STATION_Z],
  [FIT_KEYS.crouched, STATION_Z + CROUCH_BACK_M],
  [FIT_KEYS.withdrawn, STATION_Z + CROUCH_BACK_M],
  [FIT_KEYS.risen, STATION_Z + CROUCH_BACK_M],
  [FIT_KEYS.stood, BACK_Z],
];

const LEAN_KEYS: readonly Key<number>[] = [
  [FIT_KEYS.settleStart, 0],
  [FIT_KEYS.crouched, LEAN_RAD],
  [FIT_KEYS.withdrawn, LEAN_RAD],
  [FIT_KEYS.risen, 0],
];

function heightKeys(gait: GaitId): readonly Key<number>[] {
  return [
    [FIT_KEYS.settleStart, WALK_HEIGHT_M[gait]],
    [FIT_KEYS.crouched, CROUCH_HEIGHT_M],
    [FIT_KEYS.withdrawn, CROUCH_HEIGHT_M],
    [FIT_KEYS.risen, STAND_HEIGHT_M],
  ];
}

function hermiteInto(from: number, to: number, startSlope: number, share: number): number {
  const s2 = share * share;
  const s3 = s2 * share;
  return (2 * s3 - 3 * s2 + 1) * from + (s3 - 2 * s2 + share) * startSlope + (3 * s2 - 2 * s3) * to;
}

export function walkPelvisZ(seconds: number): number {
  if (seconds <= LAST_STRIKE_SECONDS) return WALK_START_Z + WALK_SPEED * seconds;
  if (seconds >= FIT_KEYS.settleStart) return easedKeys(Z_KEYS, seconds);
  const span = FIT_KEYS.settleStart - LAST_STRIKE_SECONDS;
  const share = (seconds - LAST_STRIKE_SECONDS) / span;
  return hermiteInto(LAST_WALK_Z, STATION_Z, WALK_SPEED * span, share);
}

function swayX(seconds: number, gait: GaitId): number {
  const fade = 1 - smoothstep(seconds, LAST_STRIKE_SECONDS, FIT_KEYS.settleStart);
  const phase = (2 * Math.PI * (seconds - SWAY_CENTRE_SECONDS)) / STRIDE_SECONDS;
  return -SWAY_M[gait] * Math.sin(phase) * fade;
}

function reachableHeight(pelvis: Point, ankle: Point, hipX: number): number {
  const dx = ankle[0] - (pelvis[0] + hipX);
  const dz = ankle[2] - pelvis[2];
  return ankle[1] + Math.sqrt(Math.max(LEG_REACH_M ** 2 - dx * dx - dz * dz, 0));
}

function heightWithin(pelvis: Point, seconds: number): number {
  return SIDE_IDS.reduce((height, side) => {
    const hipX = side === 'right' ? -HIP_HALF_SPAN_M : HIP_HALF_SPAN_M;
    return Math.min(height, reachableHeight(pelvis, footAt(side, seconds).ankle, hipX));
  }, pelvis[1]);
}

export function rootAt(seconds: number, gait: GaitId): RootTransform {
  const wanted: Point = [
    swayX(seconds, gait),
    easedKeys(heightKeys(gait), seconds),
    walkPelvisZ(seconds),
  ];
  return {
    position: [wanted[0], heightWithin(wanted, seconds), wanted[2]],
    yaw: 0,
    pitch: easedKeys(LEAN_KEYS, seconds),
    roll: 0,
  };
}

export function stationZ(seconds: number): number {
  if (seconds < FIT_KEYS.settleStart) return walkPelvisZ(seconds);
  return seconds < FIT_KEYS.backStepRight ? STATION_Z : BACK_Z;
}
