import { Quaternion, Vector3 } from 'three';
import { smoothstep, toRadians } from '@core/math';
import type { FitId, PartPose, Point, Quat, SegmentTransform } from '../ids';
import { FITTED_KNEE_RAD, kneeLinkage } from './knee';
import { BAY, PART_PIN_AXIS, PART_UPPER_EYE } from './layout';
import { FIT_KEYS } from './phases';
import { forwardKinematics, localToWorld } from './skeleton';
import { unfinishedPoseAt } from './unfinished';

export const APPROACH_M = 0.03;
export const MISS_OFFSET_M = 0.008;
export const SWING_OUT_RAD = toRadians(30);

export interface SeatKeys {
  readonly upper: number;
  readonly rod: number;
}

export const SEAT_KEYS: Readonly<Record<FitId, SeatKeys>> = {
  clean: { upper: FIT_KEYS.upperSeated, rod: FIT_KEYS.rodSeated },
  miss: { upper: FIT_KEYS.missUpperSeated, rod: FIT_KEYS.missRodSeated },
};

interface BayKey {
  readonly at: number;
  readonly eye: Point;
  readonly swing: number;
}

const PIN_AXIS = new Vector3(...PART_PIN_AXIS);
const UPPER_EYE = new Vector3(...PART_UPPER_EYE);
const turn = new Quaternion();
const point = new Vector3();

function along(from: Point, direction: Point, distance: number): Point {
  return [
    from[0] + direction[0] * distance,
    from[1] + direction[1] * distance,
    from[2] + direction[2] * distance,
  ];
}

function unit(from: Point, to: Point): Point {
  const span = new Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
  return [span.x, span.y, span.z];
}

function tiltTowards(rodPin: Point): number {
  const [, y, z] = unit(rodPin, BAY.upperPin);
  return Math.atan2(z, y);
}

const FITTED_TILT = tiltTowards(kneeLinkage(FITTED_KNEE_RAD).rodPin);
const BAY_AXIS = unit(kneeLinkage(FITTED_KNEE_RAD).rodPin, BAY.upperPin);
const OUT_OF_BAY: Point = [0, BAY_AXIS[2], -BAY_AXIS[1]];
const SHORT_OF_PIN = along(BAY.upperPin, BAY_AXIS, -APPROACH_M);
const OFF_THE_PIN = along(BAY.upperPin, OUT_OF_BAY, MISS_OFFSET_M);
const BACKED_OUT = along(SHORT_OF_PIN, OUT_OF_BAY, MISS_OFFSET_M);

const PATHS: Readonly<Record<FitId, readonly BayKey[]>> = {
  clean: [
    { at: FIT_KEYS.prePin, eye: SHORT_OF_PIN, swing: SWING_OUT_RAD },
    { at: FIT_KEYS.upperSeated, eye: BAY.upperPin, swing: SWING_OUT_RAD },
    { at: FIT_KEYS.rodSeated, eye: BAY.upperPin, swing: 0 },
    { at: FIT_KEYS.pressed, eye: BAY.upperPin, swing: 0 },
  ],
  miss: [
    { at: FIT_KEYS.prePin, eye: SHORT_OF_PIN, swing: SWING_OUT_RAD },
    { at: FIT_KEYS.bump, eye: OFF_THE_PIN, swing: SWING_OUT_RAD },
    { at: FIT_KEYS.backedOut, eye: BACKED_OUT, swing: SWING_OUT_RAD },
    { at: FIT_KEYS.missUpperSeated, eye: BAY.upperPin, swing: SWING_OUT_RAD },
    { at: FIT_KEYS.missRodSeated, eye: BAY.upperPin, swing: 0 },
    { at: FIT_KEYS.pressed, eye: BAY.upperPin, swing: 0 },
  ],
};

let thigh: SegmentTransform | null = null;

export function unfinishedThigh(): SegmentTransform {
  thigh ??= forwardKinematics(unfinishedPoseAt(0, false)).rightThigh;
  return thigh;
}

export function bayToWorld(local: Point): Point {
  return localToWorld(unfinishedThigh(), local);
}

function partInBay(eye: Point, tilt: number): PartPose {
  turn.setFromAxisAngle(PIN_AXIS, tilt);
  point.copy(UPPER_EYE).applyQuaternion(turn);
  const centre: Point = [eye[0] - point.x, eye[1] - point.y, eye[2] - point.z];
  return { position: centre, quaternion: [turn.x, turn.y, turn.z, turn.w] };
}

function toWorld({ position, quaternion }: PartPose): PartPose {
  const frame = unfinishedThigh();
  const rotation = new Quaternion(...frame.quaternion).multiply(new Quaternion(...quaternion));
  const world: Quat = [rotation.x, rotation.y, rotation.z, rotation.w];
  return { position: localToWorld(frame, position), quaternion: world };
}

function blendPoints(from: Point, to: Point, share: number): Point {
  return [
    from[0] + (to[0] - from[0]) * share,
    from[1] + (to[1] - from[1]) * share,
    from[2] + (to[2] - from[2]) * share,
  ];
}

function keyedPose(keys: readonly BayKey[], seconds: number): PartPose {
  const next = keys.findIndex(({ at }) => seconds < at);
  if (next <= 0) {
    const { eye, swing } = keys[next === 0 ? 0 : keys.length - 1];
    return partInBay(eye, FITTED_TILT + swing);
  }
  const from = keys[next - 1];
  const to = keys[next];
  const share = smoothstep(seconds, from.at, to.at);
  const swing = from.swing + (to.swing - from.swing) * share;
  return partInBay(blendPoints(from.eye, to.eye, share), FITTED_TILT + swing);
}

export function partPathAt(seconds: number, fit: FitId): PartPose | null {
  if (seconds < FIT_KEYS.prePin || seconds > FIT_KEYS.pressed) return null;
  return toWorld(keyedPose(PATHS[fit], seconds));
}

export function fittedPartPose(kneeRad: number): PartPose {
  return toWorld(partInBay(BAY.upperPin, tiltTowards(kneeLinkage(kneeRad).rodPin)));
}

export function upperPinWorld(): Point {
  return bayToWorld(BAY.upperPin);
}

export function linkagePinWorld(kneeRad: number): Point {
  return bayToWorld(kneeLinkage(kneeRad).rodPin);
}
