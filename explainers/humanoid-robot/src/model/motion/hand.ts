import { Quaternion, Vector3 } from 'three';
import { smoothstep, toRadians } from '@core/math';
import type { FitId, GaitId, PartPose, Point, Quat, SkeletonTransforms } from '../../ids';
import { PART_IN_HAND } from '../layout';
import { partPathAt } from '../partPath';
import { FIT_KEYS } from '../phases';
import { forwardKinematics, localToWorld } from '../skeleton';
import type { HandTarget } from './arms';
import { carryTurn, carryingArm, reachingArm } from './arms';
import { basePose } from './body';
import { releaseShare } from './fingers';
import type { JointAngles } from './legs';
import { torsoJoints } from './torso';
import type { KeyedPath, PathPose } from './keyedPath';
import { alongPath, keyedPath } from './keyedPath';

interface HandPose {
  readonly position: Point;
  readonly quaternion: Quat;
}

interface HandPaths {
  readonly reach: KeyedPath;
  readonly withdraw: KeyedPath;
}

const FIT_POLE: Point = new Vector3(-0.55, -1, -0.25).normalize().toArray();
const LIFT_FROM_START: Point = [-0.01, 0.07, 0.04];
const BELOW_PRE_PIN: Point = [-0.02, -0.06, -0.05];
const OFF_THE_PART: Point = [-0.05, -0.005, -0.03];
const ABOVE_LOWERED: Point = [0, 0.05, 0.08];
const REACH_TURN = { from: 0, to: 0.85 };
const RELEASE_TILT_RAD = toRadians(32);
const TILT_END = 0.6;
const WITHDRAW_TURN = { from: 0, to: 0.85 };
const HELD = new Quaternion(...PART_IN_HAND.quaternion);
const LET_GO = HELD.clone().invert();
const offset = new Vector3();
const rotation = new Quaternion();

function plus(a: Point, b: Point): Point {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function unit(from: Point, to: Point): Point {
  return new Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize().toArray();
}

export function handOnPart(part: PartPose): HandPose {
  const hand = new Quaternion(...part.quaternion).multiply(LET_GO);
  offset.set(...PART_IN_HAND.offset).applyQuaternion(hand);
  return {
    position: [
      part.position[0] - offset.x,
      part.position[1] - offset.y,
      part.position[2] - offset.z,
    ],
    quaternion: [hand.x, hand.y, hand.z, hand.w],
  };
}

export function graspPoint(hand: HandPose): Point {
  return localToWorld(hand, PART_IN_HAND.offset);
}

function handAt({ grasp, quaternion, pole }: PathPose): HandTarget {
  offset.set(...PART_IN_HAND.offset).applyQuaternion(rotation.set(...quaternion));
  return {
    position: [grasp[0] - offset.x, grasp[1] - offset.y, grasp[2] - offset.z],
    quaternion,
    pole,
  };
}

function opened(hand: HandTarget, share: number): HandTarget {
  return { ...hand, release: RELEASE_TILT_RAD * smoothstep(share, 0, TILT_END) };
}

function releasedHand(gait: GaitId): PathPose {
  const pressed = onPart(FIT_KEYS.pressed, 'clean');
  const base = basePose(FIT_KEYS.pressed, gait, null);
  const posed = {
    root: base.root,
    joints: { ...base.joints, ...torsoJoints(FIT_KEYS.pressed, base.joints) },
  };
  const arm = reachingArm(forwardKinematics(posed), opened(pressed, 1));
  const hand = forwardKinematics({ ...posed, joints: { ...posed.joints, ...arm } }).rightHand;
  return { grasp: graspPoint(hand), quaternion: hand.quaternion, pole: pressed.pole };
}

function armAnchor(skeleton: SkeletonTransforms, quaternion: Quat): PathPose {
  const shoulder = skeleton.rightUpperArm.position;
  const elbow = skeleton.rightForearm.position;
  return {
    grasp: graspPoint({ position: skeleton.rightHand.position, quaternion }),
    quaternion,
    pole: unit(shoulder, elbow),
  };
}

function bodyAt(seconds: number, gait: GaitId, arm: JointAngles = {}): SkeletonTransforms {
  const { root, joints } = basePose(seconds, gait, null);
  return forwardKinematics({ root, joints: { ...joints, ...arm } });
}

function partAnchor(seconds: number): PathPose {
  const part = partPathAt(seconds, 'clean');
  if (!part) throw new RangeError('The part path covers the seat only');
  return { grasp: part.position, quaternion: handOnPart(part).quaternion, pole: FIT_POLE };
}

function buildPaths(gait: GaitId): HandPaths {
  const carry = armAnchor(
    bodyAt(FIT_KEYS.reachStart, gait, carryingArm(FIT_KEYS.reachStart, 0)),
    carryTurn(FIT_KEYS.reachStart),
  );
  const lowering = bodyAt(FIT_KEYS.withdrawn, gait);
  const lowered = armAnchor(lowering, lowering.rightHand.quaternion);
  const prePin = partAnchor(FIT_KEYS.prePin);
  const pressed = releasedHand(gait);
  return {
    reach: keyedPath(
      carry,
      [plus(carry.grasp, LIFT_FROM_START), plus(prePin.grasp, BELOW_PRE_PIN)],
      prePin,
      REACH_TURN,
    ),
    withdraw: keyedPath(
      pressed,
      [plus(pressed.grasp, OFF_THE_PART), plus(lowered.grasp, ABOVE_LOWERED)],
      lowered,
      WITHDRAW_TURN,
    ),
  };
}

const paths = new Map<GaitId, HandPaths>();

function pathsFor(gait: GaitId): HandPaths {
  let built = paths.get(gait);
  if (!built) {
    built = buildPaths(gait);
    paths.set(gait, built);
  }
  return built;
}

function onPart(seconds: number, fit: FitId): HandTarget {
  const part = partPathAt(seconds, fit);
  if (!part) throw new RangeError('The part path covers the seat only');
  const hand = handOnPart(part);
  return { ...hand, pole: FIT_POLE };
}

export function rightHandTargetAt(seconds: number, fit: FitId, gait: GaitId): HandTarget | null {
  if (seconds < FIT_KEYS.reachStart || seconds >= FIT_KEYS.withdrawn) return null;
  const { reach, withdraw } = pathsFor(gait);
  if (seconds < FIT_KEYS.prePin)
    return handAt(alongPath(reach, smoothstep(seconds, FIT_KEYS.reachStart, FIT_KEYS.prePin)));
  if (seconds <= FIT_KEYS.pressed) return onPart(seconds, fit);
  if (seconds < FIT_KEYS.fingersOpen)
    return opened(onPart(FIT_KEYS.pressed, fit), releaseShare(seconds));
  return handAt(alongPath(withdraw, smoothstep(seconds, FIT_KEYS.fingersOpen, FIT_KEYS.withdrawn)));
}
