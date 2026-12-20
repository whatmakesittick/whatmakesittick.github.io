import { clamp } from '@core/math';
import type {
  GripId,
  JointId,
  KneeReading,
  MotionChoices,
  Pose,
  RobotReading,
  SkeletonTransforms,
  UnfinishedReading,
} from '../ids';
import { balanceAt, contactsAt } from './balance';
import type { Load } from './balance';
import { fitAt } from './fit';
import { gripAt } from './grip';
import { kneeLinkage, kneePush } from './knee';
import { PART } from './layout';
import { poseAt } from './motion';
import { CYCLE_SECONDS, phaseAt } from './phases';
import { GRASP_POINT, JOINT_SPECS, forwardKinematics, localToWorld } from './skeleton';
import { unfinishedPoseAt, visorLightAt } from './unfinished';

export interface RobotChoices extends MotionChoices {
  grip: GripId;
}

const HANGING_LEG_LOAD_N = 0;

const FINGER_CURLS: readonly JointId[] = [
  'rightThumbBase',
  'rightThumbMid',
  'rightThumbTip',
  'rightIndexBase',
  'rightIndexMid',
  'rightIndexTip',
  'rightMiddleBase',
  'rightMiddleMid',
  'rightMiddleTip',
  'rightRingBase',
  'rightRingMid',
  'rightRingTip',
  'rightLittleBase',
  'rightLittleMid',
  'rightLittleTip',
];

export function kneeReadingOf(kneeRad: number, legLoad: number): KneeReading {
  const { actuatorLength, rodExtension, screwTurns } = kneeLinkage(kneeRad);
  return {
    angle: kneeRad,
    actuatorLength,
    rodExtension,
    screwTurns,
    legLoad,
    pushLinkage: kneePush(kneeRad, legLoad, 'linkage'),
    pushLever: kneePush(kneeRad, legLoad, 'lever'),
  };
}

export function fingerCloseOf({ joints }: Pose): number {
  const total = FINGER_CURLS.reduce((sum, id) => {
    const { min, max } = JOINT_SPECS[id];
    return sum + clamp((joints[id] - min) / (max - min), 0, 1);
  }, 0);
  return total / FINGER_CURLS.length;
}

function heldLoad(skeleton: SkeletonTransforms): Load {
  return { kg: PART.massKg, point: localToWorld(skeleton.rightHand, GRASP_POINT.right) };
}

export function unfinishedAt(seconds: number, fitted: boolean): UnfinishedReading {
  const pose = unfinishedPoseAt(seconds, fitted);
  return {
    pose,
    skeleton: forwardKinematics(pose),
    knee: kneeReadingOf(pose.joints.rightKneePitch, HANGING_LEG_LOAD_N),
    light: visorLightAt(seconds, fitted),
  };
}

export function robotAt(seconds: number, choices: RobotChoices): RobotReading {
  const at = clamp(seconds, 0, CYCLE_SECONDS);
  const motion: MotionChoices = {
    fit: choices.fit,
    gait: choices.gait,
    kneeBend: choices.kneeBend,
  };
  const pose = poseAt(at, motion);
  const skeleton = forwardKinematics(pose);
  const fit = fitAt(at, choices, skeleton);
  const grip = gripAt(at, choices.grip, fit);
  const contacts = contactsAt(at, choices.gait, choices.kneeBend !== null);
  const balance = balanceAt(skeleton, contacts, grip.holding ? heldLoad(skeleton) : null);
  return {
    phase: phaseAt(at),
    seconds: at,
    choices: motion,
    pose,
    skeleton,
    knee: kneeReadingOf(pose.joints.rightKneePitch, balance.groundRight),
    balance,
    grip,
    fit,
    unfinished: unfinishedAt(at, fit.fitted),
    fingerClose: fingerCloseOf(pose),
  };
}
