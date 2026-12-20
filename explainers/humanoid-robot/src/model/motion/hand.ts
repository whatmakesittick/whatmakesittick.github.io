import { Quaternion, Vector3 } from 'three';
import { smoothstep } from '@core/math';
import type { FitId, PartPose, Point, Quat } from '../../ids';
import { PART_IN_HAND } from '../layout';
import { partPathAt } from '../partPath';
import { FIT_KEYS } from '../phases';
import { forwardKinematics, localToWorld } from '../skeleton';
import type { HandTarget } from './arms';
import { basePose } from './body';
import { blendPoint, blendQuat } from './keys';

interface HandPose {
  readonly position: Point;
  readonly quaternion: Quat;
}

const FIT_POLE: Point = new Vector3(0, -1, -0.33).normalize().toArray();
const HELD = new Quaternion(...PART_IN_HAND.quaternion);
const LET_GO = HELD.clone().invert();
const offset = new Vector3();

function unit(point: Point): Point {
  return new Vector3(...point).normalize().toArray();
}

function armFrameAt(seconds: number): HandTarget {
  const skeleton = forwardKinematics(basePose(seconds, 'gen2', null));
  const shoulder = skeleton.rightUpperArm.position;
  const elbow = skeleton.rightForearm.position;
  return {
    position: skeleton.rightHand.position,
    quaternion: skeleton.rightHand.quaternion,
    pole: unit([elbow[0] - shoulder[0], elbow[1] - shoulder[1], elbow[2] - shoulder[2]]),
  };
}

let frames: { carry: HandTarget; hanging: HandTarget } | null = null;

function armFrames(): { carry: HandTarget; hanging: HandTarget } {
  frames ??= {
    carry: armFrameAt(FIT_KEYS.reachStart),
    hanging: armFrameAt(FIT_KEYS.withdrawn),
  };
  return frames;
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

function handOnPath(seconds: number, fit: FitId): HandPose {
  const part = partPathAt(seconds, fit);
  if (!part) throw new RangeError('The part path covers the seat only');
  return handOnPart(part);
}

function between(from: HandTarget, to: HandTarget, share: number): HandTarget {
  return {
    position: blendPoint(from.position, to.position, share),
    quaternion: blendQuat(from.quaternion, to.quaternion, share),
    pole: unit(blendPoint(from.pole, to.pole, share)),
  };
}

function onPole(hand: HandPose): HandTarget {
  return { ...hand, pole: FIT_POLE };
}

export function rightHandTargetAt(seconds: number, fit: FitId): HandTarget | null {
  if (seconds < FIT_KEYS.reachStart || seconds >= FIT_KEYS.withdrawn) return null;
  const { carry, hanging } = armFrames();
  if (seconds < FIT_KEYS.prePin) {
    const share = smoothstep(seconds, FIT_KEYS.reachStart, FIT_KEYS.prePin);
    return between(carry, onPole(handOnPath(FIT_KEYS.prePin, fit)), share);
  }
  if (seconds <= FIT_KEYS.pressed) return onPole(handOnPath(seconds, fit));
  const pressed = onPole(handOnPath(FIT_KEYS.pressed, fit));
  return between(pressed, hanging, smoothstep(seconds, FIT_KEYS.fingersOpen, FIT_KEYS.withdrawn));
}

export function graspPoint(hand: HandPose): Point {
  return localToWorld(hand, PART_IN_HAND.offset);
}
