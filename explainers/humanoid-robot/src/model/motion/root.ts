import { smoothstep, toRadians } from '@core/math';
import type { Key } from '@core/rig/curve';
import { SIDE_IDS } from '../../ids';
import type { GaitId, Point, RootTransform } from '../../ids';
import { ANKLE_HEIGHT, FOOTFALLS, STANCE_HALF_WIDTH } from '../layout';
import { STEP_BACK_TRANSFERS } from '../balance';
import { CLOSING_STEP, CROUCH_KNEE_DEG, FIT_KEYS } from '../phases';
import { LAST_STRIKE_SECONDS, footPhaseAt, stanceFoot } from './feet';
import { easedKeys } from './keys';
import { HIP_HALF_SPAN_M, LEG_REACH_M, SHIN_M, THIGH_M } from './limbs';
import {
  FLAT_KNEE_RAD,
  FLAT_SLOW_SECONDS,
  WALK_SPEED,
  blendRoots,
  meanWalkZ,
  walkRoot,
} from './walk';

export const LEAN_RAD = toRadians(12);
export const CROUCH_BACK_M = -0.04;

const SETTLE_KNEE_RAD: Readonly<Record<GaitId, number>> = {
  gen2: toRadians(30),
  flat: FLAT_KNEE_RAD,
};
const STEP_BACK_KNEE_RAD = toRadians(38);
const STAND_KNEE_RAD = toRadians(15);
const WEIGHT_SHIFT_M = 0.05;
const BACK_SHIFT = { start: 0.4, early: 0.02, over: 0.6, late: 0.03, settle: 0.1, rest: 0.03 };
const BALANCE = { reach: 0.004, height: 0.003, reachPeriod: 2.2, heightPeriod: 3.1, fade: 0.6 };
const SHIFT_SECONDS = { offRight: 0.5, ontoRight: 0.3, ontoBoth: 0.3 } as const;

function ankleZOfStep(lands: number): number {
  const footfall = FOOTFALLS.find((step) => step.lands === lands);
  if (!footfall) throw new Error(`no footfall lands at ${lands} s`);
  return footfall.ankle[2];
}

const STATION_Z = ankleZOfStep(CLOSING_STEP.lands);
const BACK_Z = ankleZOfStep(FIT_KEYS.backStepLeft);
const FOOT_OFFSET_X = STANCE_HALF_WIDTH - HIP_HALF_SPAN_M;

function legSpan(kneeRad: number): number {
  return Math.sqrt(THIGH_M ** 2 + SHIN_M ** 2 + 2 * THIGH_M * SHIN_M * Math.cos(kneeRad));
}

function heightFor(kneeRad: number, behind = 0): number {
  return ANKLE_HEIGHT + Math.sqrt(legSpan(kneeRad) ** 2 - FOOT_OFFSET_X ** 2 - behind ** 2);
}

export const CROUCH_HEIGHT_M = heightFor(toRadians(CROUCH_KNEE_DEG), CROUCH_BACK_M);
export const STAND_HEIGHT_M = heightFor(STAND_KNEE_RAD);

const { offRight, ontoRight, ontoBoth } = STEP_BACK_TRANSFERS;

const X_KEYS: readonly Key<number>[] = [
  [FIT_KEYS.settleStart, 0],
  [offRight.end - SHIFT_SECONDS.offRight, 0],
  [offRight.end, WEIGHT_SHIFT_M],
  [ontoRight.end - SHIFT_SECONDS.ontoRight, WEIGHT_SHIFT_M],
  [ontoRight.end, -WEIGHT_SHIFT_M],
  [ontoBoth.start, -WEIGHT_SHIFT_M],
  [ontoBoth.start + SHIFT_SECONDS.ontoBoth, 0],
];

const STOP_FROM: Readonly<Record<GaitId, number>> = {
  gen2: LAST_STRIKE_SECONDS,
  flat: LAST_STRIKE_SECONDS + FLAT_SLOW_SECONDS,
};
const RATE_SECONDS = 0.001;

function walkAxis(seconds: number, gait: GaitId, axis: number): number {
  return walkRoot(seconds, gait).position[axis];
}

function stopSpeed(gait: GaitId, axis: number): number {
  const start = STOP_FROM[gait];
  return (walkAxis(start, gait, axis) - walkAxis(start - RATE_SECONDS, gait, axis)) / RATE_SECONDS;
}

const STOP_SPAN: Readonly<Record<GaitId, number>> = {
  gen2: FIT_KEYS.settleStart - STOP_FROM.gen2,
  flat: FIT_KEYS.settleStart - STOP_FROM.flat,
};
const SETTLE_Z: Readonly<Record<GaitId, number>> = {
  gen2: STATION_Z,
  flat: walkAxis(STOP_FROM.flat, 'flat', 2) + (stopSpeed('flat', 2) * STOP_SPAN.flat) / 3,
};

const zKeys = (settleZ: number): readonly Key<number>[] => [
  [FIT_KEYS.settleStart, settleZ],
  [FIT_KEYS.crouched, STATION_Z + CROUCH_BACK_M],
  [FIT_KEYS.withdrawn, STATION_Z + CROUCH_BACK_M],
  [FIT_KEYS.risen, STATION_Z],
  [FIT_KEYS.backStepRight - BACK_SHIFT.start, STATION_Z - BACK_SHIFT.early],
  [FIT_KEYS.backStepRight + BACK_SHIFT.over, BACK_Z + BACK_SHIFT.late],
  [FIT_KEYS.stood - BACK_SHIFT.settle, BACK_Z + BACK_SHIFT.rest],
];
const Z_KEYS: Readonly<Record<GaitId, readonly Key<number>[]>> = {
  gen2: zKeys(SETTLE_Z.gen2),
  flat: zKeys(SETTLE_Z.flat),
};

const heightKeys = (settleKnee: number): readonly Key<number>[] => [
  [FIT_KEYS.settleStart, heightFor(settleKnee)],
  [FIT_KEYS.crouched, CROUCH_HEIGHT_M],
  [FIT_KEYS.withdrawn, CROUCH_HEIGHT_M],
  [FIT_KEYS.risen, heightFor(STEP_BACK_KNEE_RAD)],
  [FIT_KEYS.backStepLeft, heightFor(STEP_BACK_KNEE_RAD)],
  [FIT_KEYS.stood, STAND_HEIGHT_M],
];
const HEIGHT_KEYS: Readonly<Record<GaitId, readonly Key<number>[]>> = {
  gen2: heightKeys(SETTLE_KNEE_RAD.gen2),
  flat: heightKeys(SETTLE_KNEE_RAD.flat),
};

const LEAN_KEYS: readonly Key<number>[] = [
  [FIT_KEYS.settleStart, 0],
  [FIT_KEYS.crouched, LEAN_RAD],
  [FIT_KEYS.withdrawn, LEAN_RAD],
  [FIT_KEYS.risen, 0],
];

function balanceFade(seconds: number): number {
  return (
    smoothstep(seconds, FIT_KEYS.crouched, FIT_KEYS.crouched + BALANCE.fade) *
    (1 - smoothstep(seconds, FIT_KEYS.withdrawn - BALANCE.fade, FIT_KEYS.withdrawn))
  );
}

function balanceWave(seconds: number, period: number): number {
  return Math.sin((2 * Math.PI * (seconds - FIT_KEYS.crouched)) / period);
}

function stationRoot(seconds: number, gait: GaitId): RootTransform {
  const fade = balanceFade(seconds);
  return {
    position: [
      easedKeys(X_KEYS, seconds),
      easedKeys(HEIGHT_KEYS[gait], seconds) +
        fade * BALANCE.height * balanceWave(seconds, BALANCE.heightPeriod),
      easedKeys(Z_KEYS[gait], seconds) +
        fade * BALANCE.reach * balanceWave(seconds, BALANCE.reachPeriod),
    ],
    yaw: 0,
    pitch: easedKeys(LEAN_KEYS, seconds),
    roll: 0,
  };
}

function reachableHeight(pelvis: Point, ankle: Point, hipX: number): number {
  const dx = ankle[0] - (pelvis[0] + hipX);
  const dz = ankle[2] - pelvis[2];
  return ankle[1] + Math.sqrt(Math.max(LEG_REACH_M ** 2 - dx * dx - dz * dz, 0));
}

function plantedAnkle(side: 'right' | 'left', seconds: number, gait: GaitId): Point | null {
  const phase = footPhaseAt(side, seconds);
  return phase.kind === 'stance' ? stanceFoot(phase.step, seconds, gait).ankle : null;
}

function withinReach(root: RootTransform, seconds: number, gait: GaitId): RootTransform {
  const [x, y, z] = root.position;
  const height = SIDE_IDS.reduce((most, side) => {
    const hipX = side === 'right' ? -HIP_HALF_SPAN_M : HIP_HALF_SPAN_M;
    const ankle = plantedAnkle(side, seconds, gait);
    return ankle ? Math.min(most, reachableHeight(root.position, ankle, hipX)) : most;
  }, y);
  return { ...root, position: [x, height, z] };
}

export function rootAt(seconds: number, gait: GaitId): RootTransform {
  if (seconds <= STOP_FROM[gait]) return walkRoot(seconds, gait);
  if (seconds >= FIT_KEYS.settleStart) {
    return withinReach(stationRoot(seconds, gait), seconds, gait);
  }
  const share = smoothstep(seconds, STOP_FROM[gait], FIT_KEYS.settleStart);
  const blended = blendRoots(walkRoot(seconds, gait), stationRoot(seconds, gait), share);
  const [x] = blended.position;
  const height = stopping(seconds, gait, 1, HEIGHT_KEYS[gait][0][1]);
  return { ...blended, position: [x, height, stopping(seconds, gait, 2, SETTLE_Z[gait])] };
}

function hermiteInto(from: number, to: number, startSlope: number, share: number): number {
  const s2 = share * share;
  const s3 = s2 * share;
  return (2 * s3 - 3 * s2 + 1) * from + (s3 - 2 * s2 + share) * startSlope + (3 * s2 - 2 * s3) * to;
}

function stopping(seconds: number, gait: GaitId, axis: number, settled: number): number {
  const start = STOP_FROM[gait];
  const span = STOP_SPAN[gait];
  const share = (seconds - start) / span;
  return hermiteInto(walkAxis(start, gait, axis), settled, stopSpeed(gait, axis) * span, share);
}

export function stationZ(seconds: number): number {
  if (seconds <= LAST_STRIKE_SECONDS) return meanWalkZ(seconds);
  if (seconds < FIT_KEYS.settleStart) {
    const span = FIT_KEYS.settleStart - LAST_STRIKE_SECONDS;
    const share = (seconds - LAST_STRIKE_SECONDS) / span;
    return hermiteInto(meanWalkZ(LAST_STRIKE_SECONDS), STATION_Z, WALK_SPEED * span, share);
  }
  return seconds < FIT_KEYS.backStepRight ? STATION_Z : BACK_Z;
}
