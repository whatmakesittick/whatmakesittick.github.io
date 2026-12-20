import { Quaternion, Vector3 } from 'three';
import { clamp, toRadians } from '@core/math';
import { SIDE_IDS } from '../ids';
import type {
  ActuatorDesignId,
  JointId,
  Point,
  Pose,
  RootTransform,
  SegmentId,
  SegmentTransform,
  Side,
  SkeletonTransforms,
} from '../ids';
import { STATURE_M } from './scale';

export type JointAxis = 'x' | 'y' | 'z';
export type JointSign = 1 | -1;

export interface JointSpec {
  readonly id: JointId;
  readonly segment: SegmentId;
  readonly axis: JointAxis;
  readonly sign: JointSign;
  readonly min: number;
  readonly max: number;
  readonly design: ActuatorDesignId | null;
}

export interface SegmentSpec {
  readonly id: SegmentId;
  readonly parent: SegmentId | null;
  readonly offset: Point;
  readonly end: Point;
}

export const PELVIS_HEIGHT_M = 0.914;
export const SOLE_BELOW_ANKLE_M = 0.125;

const WAIST_ABOVE_PELVIS_M = 0.1;
const SHOULDER_HALF_SPAN_M = 0.225;
const SHOULDER_ABOVE_WAIST_M = 0.391;
const NECK_ABOVE_WAIST_M = 0.458;
const HEAD_PIVOT_ABOVE_NECK_M = 0.07;
const HEAD_TOP_ABOVE_PIVOT_M =
  STATURE_M - PELVIS_HEIGHT_M - WAIST_ABOVE_PELVIS_M - NECK_ABOVE_WAIST_M - HEAD_PIVOT_ABOVE_NECK_M;
const UPPER_ARM_M = 0.275;
const FOREARM_M = 0.256;
const PALM_M = 0.095;
const HIP_HALF_SPAN_M = 0.09;
const THIGH_M = 0.407;
const SHIN_M = 0.382;
const TOE_HINGE_ABOVE_SOLE_M = 0.015;

export const HEAD = { height: 0.215, width: 0.152, topAbovePivot: HEAD_TOP_ABOVE_PIVOT_M } as const;

export const FOOT = {
  heelZ: -0.06,
  toeHingeZ: 0.13,
  toeTipZ: 0.182,
  width: 0.095,
  soleY: -SOLE_BELOW_ANKLE_M,
  toeHingeY: TOE_HINGE_ABOVE_SOLE_M - SOLE_BELOW_ANKLE_M,
} as const;

const RIGHT_GRASP_POINT: Point = [0.04, -0.075, 0];

const FINGER_NAMES = ['Index', 'Middle', 'Ring', 'Little'] as const;
const PHALANGES = [1, 2, 3] as const;
const CURLS = ['Base', 'Mid', 'Tip'] as const;

type FingerName = (typeof FINGER_NAMES)[number];
type DigitName = FingerName | 'Thumb';
type Phalanx = (typeof PHALANGES)[number];
type Curl = (typeof CURLS)[number];
type CentralSegmentId = 'pelvis' | 'chest' | 'neck' | 'head';
type LimbSegmentName =
  'UpperArm' | 'Forearm' | 'Hand' | `${DigitName}${Phalanx}` | 'Thigh' | 'Shin' | 'Foot' | 'Toe';
type LimbJointName =
  | 'ShoulderPitch'
  | 'ShoulderRoll'
  | 'ShoulderYaw'
  | 'ElbowPitch'
  | 'WristRoll'
  | 'WristPitch'
  | 'WristYaw'
  | 'HipYaw'
  | 'HipRoll'
  | 'HipPitch'
  | 'KneePitch'
  | 'AnklePitch'
  | 'AnkleRoll'
  | 'ToePitch'
  | 'ThumbSwing'
  | `${DigitName}${Curl}`;

type DegreeLimits = readonly [min: number, max: number];

interface LimbLink {
  readonly name: LimbSegmentName;
  readonly parent: LimbSegmentName | CentralSegmentId;
  readonly offset: Point;
  readonly end: Point;
}

interface LimbJoint {
  readonly name: LimbJointName;
  readonly segment: LimbSegmentName;
  readonly axis: JointAxis;
  readonly rightSign: JointSign;
  readonly limitsDeg: DegreeLimits;
  readonly design: ActuatorDesignId | null;
}

interface CentralJoint {
  readonly id: JointId;
  readonly segment: CentralSegmentId;
  readonly axis: JointAxis;
  readonly sign: JointSign;
  readonly limitsDeg: DegreeLimits;
  readonly design: ActuatorDesignId | null;
}

interface FingerShape {
  readonly knuckleZ: number;
  readonly lengths: readonly [number, number, number];
}

const FINGER_SHAPES: Readonly<Record<FingerName, FingerShape>> = {
  Index: { knuckleZ: 0.027, lengths: [0.04, 0.026, 0.022] },
  Middle: { knuckleZ: 0.009, lengths: [0.044, 0.028, 0.023] },
  Ring: { knuckleZ: -0.009, lengths: [0.042, 0.026, 0.022] },
  Little: { knuckleZ: -0.026, lengths: [0.034, 0.021, 0.018] },
};

const THUMB_BASE: Point = [0.025, -0.03, 0.02];
const THUMB_LENGTHS = [0.045, 0.035, 0.028] as const;
const FINGER_DIRECTION: Point = [0, -1, 0];
const THUMB_DIRECTION: Point = [0, 0, 1];
const TOE_HINGE: Point = [0, FOOT.toeHingeY, FOOT.toeHingeZ];
const TOE_TIP_FROM_HINGE: Point = [0, FOOT.soleY - FOOT.toeHingeY, FOOT.toeTipZ - FOOT.toeHingeZ];

const FINGER_CURL_LIMITS_DEG: readonly DegreeLimits[] = [
  [0, 90],
  [0, 100],
  [0, 80],
];
const THUMB_CURL_LIMITS_DEG: readonly DegreeLimits[] = [
  [0, 60],
  [0, 70],
  [0, 80],
];
const THUMB_SWING_LIMITS_DEG: DegreeLimits = [0, 90];

const CENTRAL_SEGMENTS: readonly SegmentSpec[] = [
  { id: 'pelvis', parent: null, offset: [0, 0, 0], end: [0, WAIST_ABOVE_PELVIS_M, 0] },
  {
    id: 'chest',
    parent: 'pelvis',
    offset: [0, WAIST_ABOVE_PELVIS_M, 0],
    end: [0, NECK_ABOVE_WAIST_M, 0],
  },
  {
    id: 'neck',
    parent: 'chest',
    offset: [0, NECK_ABOVE_WAIST_M, 0],
    end: [0, HEAD_PIVOT_ABOVE_NECK_M, 0],
  },
  {
    id: 'head',
    parent: 'neck',
    offset: [0, HEAD_PIVOT_ABOVE_NECK_M, 0],
    end: [0, HEAD_TOP_ABOVE_PIVOT_M, 0],
  },
];

function scaled([x, y, z]: Point, length: number): Point {
  return [x * length, y * length, z * length];
}

function digitLinks(
  digit: DigitName,
  base: Point,
  direction: Point,
  lengths: readonly number[],
): LimbLink[] {
  return PHALANGES.map((phalanx, i) => ({
    name: `${digit}${phalanx}`,
    parent: i === 0 ? 'Hand' : `${digit}${PHALANGES[i - 1]}`,
    offset: i === 0 ? base : scaled(direction, lengths[i - 1]),
    end: scaled(direction, lengths[i]),
  }));
}

function fingerLinks(finger: FingerName): LimbLink[] {
  const { knuckleZ, lengths } = FINGER_SHAPES[finger];
  return digitLinks(finger, [0, -PALM_M, knuckleZ], FINGER_DIRECTION, lengths);
}

const LIMB_LINKS: readonly LimbLink[] = [
  {
    name: 'UpperArm',
    parent: 'chest',
    offset: [-SHOULDER_HALF_SPAN_M, SHOULDER_ABOVE_WAIST_M, 0],
    end: [0, -UPPER_ARM_M, 0],
  },
  { name: 'Forearm', parent: 'UpperArm', offset: [0, -UPPER_ARM_M, 0], end: [0, -FOREARM_M, 0] },
  { name: 'Hand', parent: 'Forearm', offset: [0, -FOREARM_M, 0], end: [0, -PALM_M, 0] },
  ...digitLinks('Thumb', THUMB_BASE, THUMB_DIRECTION, THUMB_LENGTHS),
  ...FINGER_NAMES.flatMap(fingerLinks),
  { name: 'Thigh', parent: 'pelvis', offset: [-HIP_HALF_SPAN_M, 0, 0], end: [0, -THIGH_M, 0] },
  { name: 'Shin', parent: 'Thigh', offset: [0, -THIGH_M, 0], end: [0, -SHIN_M, 0] },
  { name: 'Foot', parent: 'Shin', offset: [0, -SHIN_M, 0], end: TOE_HINGE },
  { name: 'Toe', parent: 'Foot', offset: TOE_HINGE, end: TOE_TIP_FROM_HINGE },
];

const CENTRAL_JOINTS: readonly CentralJoint[] = [
  {
    id: 'torsoYaw',
    segment: 'chest',
    axis: 'y',
    sign: 1,
    limitsDeg: [-45, 45],
    design: 'rotary110',
  },
  {
    id: 'torsoRoll',
    segment: 'chest',
    axis: 'z',
    sign: -1,
    limitsDeg: [-20, 20],
    design: 'rotary180',
  },
  { id: 'neckYaw', segment: 'neck', axis: 'y', sign: 1, limitsDeg: [-70, 70], design: null },
  { id: 'neckPitch', segment: 'head', axis: 'x', sign: 1, limitsDeg: [-30, 45], design: null },
];

function curlJoints(digit: DigitName, limits: readonly DegreeLimits[]): LimbJoint[] {
  const axis: JointAxis = digit === 'Thumb' ? 'x' : 'z';
  return CURLS.map((curl, i) => ({
    name: `${digit}${curl}`,
    segment: `${digit}${PHALANGES[i]}`,
    axis,
    rightSign: 1,
    limitsDeg: limits[i],
    design: null,
  }));
}

const LIMB_JOINTS: readonly LimbJoint[] = [
  {
    name: 'ShoulderPitch',
    segment: 'UpperArm',
    axis: 'x',
    rightSign: -1,
    limitsDeg: [-60, 180],
    design: 'rotary110',
  },
  {
    name: 'ShoulderRoll',
    segment: 'UpperArm',
    axis: 'z',
    rightSign: -1,
    limitsDeg: [-15, 120],
    design: 'rotary110',
  },
  {
    name: 'ShoulderYaw',
    segment: 'UpperArm',
    axis: 'y',
    rightSign: 1,
    limitsDeg: [-90, 90],
    design: 'rotary110',
  },
  {
    name: 'ElbowPitch',
    segment: 'Forearm',
    axis: 'x',
    rightSign: -1,
    limitsDeg: [0, 140],
    design: 'linear3900',
  },
  {
    name: 'WristRoll',
    segment: 'Hand',
    axis: 'y',
    rightSign: 1,
    limitsDeg: [-90, 90],
    design: 'rotary20',
  },
  {
    name: 'WristPitch',
    segment: 'Hand',
    axis: 'z',
    rightSign: 1,
    limitsDeg: [-70, 70],
    design: 'linear500',
  },
  {
    name: 'WristYaw',
    segment: 'Hand',
    axis: 'x',
    rightSign: -1,
    limitsDeg: [-30, 30],
    design: 'linear500',
  },
  {
    name: 'HipYaw',
    segment: 'Thigh',
    axis: 'y',
    rightSign: -1,
    limitsDeg: [-40, 40],
    design: 'rotary110',
  },
  {
    name: 'HipRoll',
    segment: 'Thigh',
    axis: 'z',
    rightSign: -1,
    limitsDeg: [-20, 45],
    design: 'rotary180',
  },
  {
    name: 'HipPitch',
    segment: 'Thigh',
    axis: 'x',
    rightSign: -1,
    limitsDeg: [-30, 120],
    design: 'linear8000',
  },
  {
    name: 'KneePitch',
    segment: 'Shin',
    axis: 'x',
    rightSign: 1,
    limitsDeg: [0, 135],
    design: 'linear8000',
  },
  {
    name: 'AnklePitch',
    segment: 'Foot',
    axis: 'x',
    rightSign: -1,
    limitsDeg: [-45, 30],
    design: 'linear3900',
  },
  {
    name: 'AnkleRoll',
    segment: 'Foot',
    axis: 'z',
    rightSign: 1,
    limitsDeg: [-25, 25],
    design: 'linear3900',
  },
  { name: 'ToePitch', segment: 'Toe', axis: 'x', rightSign: -1, limitsDeg: [0, 50], design: null },
  {
    name: 'ThumbSwing',
    segment: 'Thumb1',
    axis: 'y',
    rightSign: 1,
    limitsDeg: THUMB_SWING_LIMITS_DEG,
    design: null,
  },
  ...curlJoints('Thumb', THUMB_CURL_LIMITS_DEG),
  ...FINGER_NAMES.flatMap((finger) => curlJoints(finger, FINGER_CURL_LIMITS_DEG)),
];

const MIRRORED_AXES: Readonly<Record<JointAxis, boolean>> = { x: false, y: true, z: true };

function isCentral(name: LimbSegmentName | CentralSegmentId): name is CentralSegmentId {
  return CENTRAL_SEGMENTS.some(({ id }) => id === name);
}

export function mirrored([x, y, z]: Point): Point {
  return [-x, y, z];
}

function onSide(side: Side, point: Point): Point {
  return side === 'right' ? point : mirrored(point);
}

function sidedSegment(side: Side, { name, parent, offset, end }: LimbLink): SegmentSpec {
  return {
    id: `${side}${name}`,
    parent: isCentral(parent) ? parent : `${side}${parent}`,
    offset: onSide(side, offset),
    end: onSide(side, end),
  };
}

function signOnSide(side: Side, axis: JointAxis, rightSign: JointSign): JointSign {
  return side === 'left' && MIRRORED_AXES[axis] ? (-rightSign as JointSign) : rightSign;
}

function jointSpec(
  id: JointId,
  segment: SegmentId,
  axis: JointAxis,
  sign: JointSign,
  [minDeg, maxDeg]: DegreeLimits,
  design: ActuatorDesignId | null,
): JointSpec {
  return { id, segment, axis, sign, min: toRadians(minDeg), max: toRadians(maxDeg), design };
}

function sidedJoint(side: Side, joint: LimbJoint): JointSpec {
  return jointSpec(
    `${side}${joint.name}`,
    `${side}${joint.segment}`,
    joint.axis,
    signOnSide(side, joint.axis, joint.rightSign),
    joint.limitsDeg,
    joint.design,
  );
}

export const SEGMENTS: readonly SegmentSpec[] = [
  ...CENTRAL_SEGMENTS,
  ...SIDE_IDS.flatMap((side) => LIMB_LINKS.map((link) => sidedSegment(side, link))),
];

export const JOINTS: readonly JointSpec[] = [
  ...CENTRAL_JOINTS.map(({ id, segment, axis, sign, limitsDeg, design }) =>
    jointSpec(id, segment, axis, sign, limitsDeg, design),
  ),
  ...SIDE_IDS.flatMap((side) => LIMB_JOINTS.map((joint) => sidedJoint(side, joint))),
];

export const JOINT_SPECS = Object.fromEntries(JOINTS.map((joint) => [joint.id, joint])) as Readonly<
  Record<JointId, JointSpec>
>;

export const SEGMENT_ENDS = Object.fromEntries(
  SEGMENTS.map(({ id, end }) => [id, end]),
) as Readonly<Record<SegmentId, Point>>;

export const GRASP_POINT: Readonly<Record<Side, Point>> = {
  right: RIGHT_GRASP_POINT,
  left: mirrored(RIGHT_GRASP_POINT),
};

export const REST_ROOT: RootTransform = {
  position: [0, PELVIS_HEIGHT_M, 0],
  yaw: 0,
  pitch: 0,
  roll: 0,
};

const ROOT_ROLL_SIGN = -1;
const ROOT_PARENT = -1;

const AXIS_VECTORS: Readonly<Record<JointAxis, Vector3>> = {
  x: new Vector3(1, 0, 0),
  y: new Vector3(0, 1, 0),
  z: new Vector3(0, 0, 1),
};

interface ChainJoint {
  readonly id: JointId;
  readonly axis: Vector3;
  readonly sign: JointSign;
}

interface Chain {
  readonly id: SegmentId;
  readonly parent: number;
  readonly offset: Vector3;
  readonly joints: readonly ChainJoint[];
}

const SEGMENT_INDEX = new Map(SEGMENTS.map(({ id }, i) => [id, i]));

const CHAINS: readonly Chain[] = SEGMENTS.map(({ id, parent, offset }) => ({
  id,
  parent: parent === null ? ROOT_PARENT : (SEGMENT_INDEX.get(parent) ?? ROOT_PARENT),
  offset: new Vector3(...offset),
  joints: JOINTS.filter(({ segment }) => segment === id).map(({ id: joint, axis, sign }) => ({
    id: joint,
    axis: AXIS_VECTORS[axis],
    sign,
  })),
}));

const worldPositions = SEGMENTS.map(() => new Vector3());
const worldRotations = SEGMENTS.map(() => new Quaternion());
const turn = new Quaternion();
const pointScratch = new Vector3();
const rotationScratch = new Quaternion();

function rootRotation({ yaw, pitch, roll }: RootTransform, out: Quaternion): Quaternion {
  out.setFromAxisAngle(AXIS_VECTORS.y, yaw);
  out.multiply(turn.setFromAxisAngle(AXIS_VECTORS.x, pitch));
  return out.multiply(turn.setFromAxisAngle(AXIS_VECTORS.z, ROOT_ROLL_SIGN * roll));
}

function placeSegment(chain: Chain, index: number, pose: Pose): void {
  const position = worldPositions[index];
  const rotation = worldRotations[index];
  if (chain.parent === ROOT_PARENT) {
    position.set(...pose.root.position);
    rootRotation(pose.root, rotation);
  } else {
    const parentRotation = worldRotations[chain.parent];
    position.copy(chain.offset).applyQuaternion(parentRotation).add(worldPositions[chain.parent]);
    rotation.copy(parentRotation);
  }
  chain.joints.forEach(({ id, axis, sign }) =>
    rotation.multiply(turn.setFromAxisAngle(axis, sign * pose.joints[id])),
  );
}

function transformAt(index: number): SegmentTransform {
  const { x, y, z } = worldPositions[index];
  const rotation = worldRotations[index];
  return { position: [x, y, z], quaternion: [rotation.x, rotation.y, rotation.z, rotation.w] };
}

export function forwardKinematics(pose: Pose): SkeletonTransforms {
  CHAINS.forEach((chain, i) => placeSegment(chain, i, pose));
  return Object.fromEntries(CHAINS.map(({ id }, i) => [id, transformAt(i)])) as SkeletonTransforms;
}

export function localToWorld({ position, quaternion }: SegmentTransform, local: Point): Point {
  rotationScratch.set(...quaternion);
  const { x, y, z } = pointScratch.set(...local).applyQuaternion(rotationScratch);
  return [x + position[0], y + position[1], z + position[2]];
}

function jointsFrom(angle: (spec: JointSpec) => number): Record<JointId, number> {
  return Object.fromEntries(JOINTS.map((spec) => [spec.id, angle(spec)])) as Record<
    JointId,
    number
  >;
}

export function restPose(): Pose {
  return { root: { ...REST_ROOT }, joints: jointsFrom(() => 0) };
}

export function clampToLimits(pose: Pose): Pose {
  return {
    root: pose.root,
    joints: jointsFrom(({ id, min, max }) => clamp(pose.joints[id], min, max)),
  };
}
