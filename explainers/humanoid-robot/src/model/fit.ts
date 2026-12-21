import { Matrix4, Quaternion, Vector3 } from 'three';
import type {
  FitId,
  FitReading,
  GripId,
  PartPlace,
  PartPose,
  Point,
  SegmentTransform,
  SkeletonTransforms,
} from '../ids';
import { PART, PART_IN_HAND } from './layout';
import { poseAt } from './motion';
import { SEAT_KEYS, fittedPartPose, partPathAt } from './partPath';
import { FIT_KEYS } from './phases';
import { GRAVITY } from './scale';
import { forwardKinematics, localToWorld } from './skeleton';
import { unfinishedPoseAt } from './unfinished';

export { partPathAt } from './partPath';

export interface FitChoices {
  readonly fit: FitId;
  readonly grip: GripId;
}

const LYING_RADIUS_M = PART.housingDiameter / 2;
const UP = new Vector3(0, 1, 0);
const SIDEWAYS = new Vector3(1, 0, 0);
const MIN_LEVEL_LENGTH = 1e-6;
const HALF = 0.5;

const drops = new Map<FitId, PartPose>();
const basis = new Matrix4();
const axisY = new Vector3();
const axisX = new Vector3();

export function partInHand(hand: SegmentTransform): PartPose {
  const rotation = new Quaternion(...hand.quaternion).multiply(
    new Quaternion(...PART_IN_HAND.quaternion),
  );
  return {
    position: localToWorld(hand, PART_IN_HAND.offset),
    quaternion: [rotation.x, rotation.y, rotation.z, rotation.w],
  };
}

function dropStart(fit: FitId): PartPose {
  let start = drops.get(fit);
  if (!start) {
    const pose = poseAt(FIT_KEYS.liftSlip, { fit, gait: 'gen2', kneeBend: null });
    start = partInHand(forwardKinematics(pose).rightHand);
    drops.set(fit, start);
  }
  return start;
}

function lyingQuaternion(start: PartPose): Quaternion {
  axisY
    .set(0, 1, 0)
    .applyQuaternion(new Quaternion(...start.quaternion))
    .setY(0);
  if (axisY.length() < MIN_LEVEL_LENGTH) axisY.copy(SIDEWAYS);
  axisY.normalize();
  axisX.crossVectors(axisY, UP);
  return new Quaternion().setFromRotationMatrix(basis.makeBasis(axisX, axisY, UP));
}

function fallSeconds(start: PartPose): number {
  return Math.sqrt((2 * Math.max(start.position[1] - LYING_RADIUS_M, 0)) / GRAVITY);
}

function dropped(seconds: number, fit: FitId): FitReading {
  const start = dropStart(fit);
  const elapsed = seconds - FIT_KEYS.liftSlip;
  const duration = fallSeconds(start);
  const landed = elapsed >= duration;
  const share = landed || duration === 0 ? 1 : elapsed / duration;
  const [x, y, z] = start.position;
  const height = landed ? LYING_RADIUS_M : y - HALF * GRAVITY * elapsed * elapsed;
  const turn = new Quaternion(...start.quaternion).slerp(lyingQuaternion(start), share);
  const position: Point = [x, height, z];
  return {
    place: landed ? 'floor' : 'falling',
    part: { position, quaternion: [turn.x, turn.y, turn.z, turn.w] },
    fitted: false,
    upperOnPin: false,
    rodOnPin: false,
  };
}

function seated(seconds: number, fit: FitId, part: PartPose, place: PartPlace) {
  const keys = SEAT_KEYS[fit];
  const rodOnPin = seconds >= keys.rod;
  return { place, part, fitted: rodOnPin, upperOnPin: seconds >= keys.upper, rodOnPin };
}

export function fitAt(
  seconds: number,
  { fit, grip }: FitChoices,
  skeleton: SkeletonTransforms,
): FitReading {
  if (grip === 'light' && seconds >= FIT_KEYS.liftSlip) return dropped(seconds, fit);
  if (seconds < FIT_KEYS.prePin)
    return seated(seconds, fit, partInHand(skeleton.rightHand), 'hand');
  const onPath = partPathAt(seconds, fit);
  if (onPath) return seated(seconds, fit, onPath, 'path');
  const knee = unfinishedPoseAt(seconds, true).joints.rightKneePitch;
  return seated(seconds, fit, fittedPartPose(knee), 'fitted');
}
