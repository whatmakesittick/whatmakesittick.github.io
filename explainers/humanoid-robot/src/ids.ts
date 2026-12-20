import type { Scheme } from '@core/theme';

export const PART_IDS = [
  'head',
  'neck',
  'chest',
  'battery',
  'computer',
  'shoulderActuator',
  'elbowActuator',
  'forearmActuators',
  'wristActuator',
  'cables',
  'hand',
  'fingertips',
  'hipActuator',
  'kneeMotor',
  'rollerScrew',
  'actuatorRod',
  'kneeLinkage',
  'ankleActuators',
  'foot',
  'toe',
  'pressurePoint',
  'centreOfMass',
  'groundForce',
  'spareActuator',
  'kneeBay',
  'fixture',
  'lightStrip',
] as const;

export type PartId = (typeof PART_IDS)[number];

export const LABEL_PRIORITY: readonly PartId[] = [
  'spareActuator',
  'kneeMotor',
  'rollerScrew',
  'actuatorRod',
  'kneeLinkage',
  'forearmActuators',
  'cables',
  'fingertips',
  'pressurePoint',
  'centreOfMass',
  'kneeBay',
  'lightStrip',
  'battery',
  'computer',
  'foot',
  'toe',
  'fixture',
  'head',
  'neck',
  'chest',
  'shoulderActuator',
  'elbowActuator',
  'wristActuator',
  'hand',
  'hipActuator',
  'ankleActuators',
  'groundForce',
];

export const LEFT_LABEL_PARTS: readonly PartId[] = [
  'battery',
  'shoulderActuator',
  'toe',
  'fixture',
];

export const PHASE_IDS = [
  'walk',
  'settle',
  'reach',
  'seat',
  'release',
  'stepBack',
  'wake',
] as const;

export type PhaseId = (typeof PHASE_IDS)[number];

export const MOMENT_IDS = [
  'firstStep',
  'lastStep',
  'crouched',
  'upperSeated',
  'rodSeated',
  'kneeFlex',
  'awake',
] as const;

export type MomentId = (typeof MOMENT_IDS)[number];

export const CHAPTER_PRESET_IDS = ['body', 'knee', 'walk', 'forearm', 'fit', 'real'] as const;

export type ChapterPresetId = (typeof CHAPTER_PRESET_IDS)[number];

export const PRESET_IDS = [
  ...CHAPTER_PRESET_IDS,
  'walkerView',
  'openView',
  'sideView',
  'soleView',
  'bayView',
  'eyeView',
] as const;

export type PresetId = (typeof PRESET_IDS)[number];

export const CHAPTER_ACTION_IDS = ['moment', 'framing', 'focus', 'gait', 'grip', 'fit'] as const;

export type ChapterActionId = (typeof CHAPTER_ACTION_IDS)[number];

export const FRAMING_IDS = ['walker', 'open', 'side', 'sole', 'bay', 'eye'] as const;

export type FramingId = (typeof FRAMING_IDS)[number];

export const FIT_IDS = ['clean', 'miss'] as const;

export type FitId = (typeof FIT_IDS)[number];

export const GAIT_IDS = ['gen2', 'flat'] as const;

export type GaitId = (typeof GAIT_IDS)[number];

export const GRIP_IDS = ['light', 'right'] as const;

export type GripId = (typeof GRIP_IDS)[number];

export const ACTUATOR_FAMILY_IDS = ['rotary', 'linear'] as const;

export type ActuatorFamily = (typeof ACTUATOR_FAMILY_IDS)[number];

export const FOCUS_IDS = ['all', ...ACTUATOR_FAMILY_IDS] as const;

export type ActuatorFocus = (typeof FOCUS_IDS)[number];

export const LABEL_SET_IDS = ['walker', 'unfinished'] as const;

export type LabelSet = (typeof LABEL_SET_IDS)[number];

export const VIEW_IDS = ['shell', 'forces', 'cables', 'labels'] as const;

export type ViewId = (typeof VIEW_IDS)[number];

export type ViewOptions = Record<ViewId, boolean>;

export const CAMERA_VIEW_IDS = [
  'walkFollow',
  'walkSide',
  'kneeSection',
  'soleLow',
  'forearmClose',
  'bayClose',
  'openBody',
  'awakening',
  'robotEye',
] as const;

export type CameraView = (typeof CAMERA_VIEW_IDS)[number];

export const REGION_IDS = [
  'robot',
  'rightKnee',
  'feet',
  'rightForearm',
  'bay',
  'unfinished',
  'awakening',
] as const;

export type RegionId = (typeof REGION_IDS)[number];

export const ANCHOR_IDS = [
  'robot',
  'head',
  'rightKnee',
  'rightForearm',
  'rightHand',
  'feet',
  'bay',
  'unfinished',
  'unfinishedHead',
] as const;

export type AnchorId = (typeof ANCHOR_IDS)[number];

export const SIDE_IDS = ['right', 'left'] as const;

export type Side = (typeof SIDE_IDS)[number];

export const JOINT_IDS = [
  'torsoYaw',
  'torsoRoll',
  'neckYaw',
  'neckPitch',
  'rightShoulderPitch',
  'rightShoulderRoll',
  'rightShoulderYaw',
  'rightElbowPitch',
  'rightWristRoll',
  'rightWristPitch',
  'rightWristYaw',
  'rightHipYaw',
  'rightHipRoll',
  'rightHipPitch',
  'rightKneePitch',
  'rightAnklePitch',
  'rightAnkleRoll',
  'rightToePitch',
  'rightThumbSwing',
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
  'leftShoulderPitch',
  'leftShoulderRoll',
  'leftShoulderYaw',
  'leftElbowPitch',
  'leftWristRoll',
  'leftWristPitch',
  'leftWristYaw',
  'leftHipYaw',
  'leftHipRoll',
  'leftHipPitch',
  'leftKneePitch',
  'leftAnklePitch',
  'leftAnkleRoll',
  'leftToePitch',
  'leftThumbSwing',
  'leftThumbBase',
  'leftThumbMid',
  'leftThumbTip',
  'leftIndexBase',
  'leftIndexMid',
  'leftIndexTip',
  'leftMiddleBase',
  'leftMiddleMid',
  'leftMiddleTip',
  'leftRingBase',
  'leftRingMid',
  'leftRingTip',
  'leftLittleBase',
  'leftLittleMid',
  'leftLittleTip',
] as const;

export type JointId = (typeof JOINT_IDS)[number];

export const SEGMENT_IDS = [
  'pelvis',
  'chest',
  'neck',
  'head',
  'rightUpperArm',
  'rightForearm',
  'rightHand',
  'rightThumb1',
  'rightThumb2',
  'rightThumb3',
  'rightIndex1',
  'rightIndex2',
  'rightIndex3',
  'rightMiddle1',
  'rightMiddle2',
  'rightMiddle3',
  'rightRing1',
  'rightRing2',
  'rightRing3',
  'rightLittle1',
  'rightLittle2',
  'rightLittle3',
  'rightThigh',
  'rightShin',
  'rightFoot',
  'rightToe',
  'leftUpperArm',
  'leftForearm',
  'leftHand',
  'leftThumb1',
  'leftThumb2',
  'leftThumb3',
  'leftIndex1',
  'leftIndex2',
  'leftIndex3',
  'leftMiddle1',
  'leftMiddle2',
  'leftMiddle3',
  'leftRing1',
  'leftRing2',
  'leftRing3',
  'leftLittle1',
  'leftLittle2',
  'leftLittle3',
  'leftThigh',
  'leftShin',
  'leftFoot',
  'leftToe',
] as const;

export type SegmentId = (typeof SEGMENT_IDS)[number];

export const ACTUATOR_DESIGN_IDS = [
  'rotary20',
  'rotary110',
  'rotary180',
  'linear500',
  'linear3900',
  'linear8000',
] as const;

export type ActuatorDesignId = (typeof ACTUATOR_DESIGN_IDS)[number];

export const PART_PLACE_IDS = ['hand', 'path', 'fitted', 'falling', 'floor'] as const;

export type PartPlace = (typeof PART_PLACE_IDS)[number];

export type Point = readonly [x: number, y: number, z: number];

export type Quat = readonly [x: number, y: number, z: number, w: number];

export interface RootTransform {
  position: Point;
  yaw: number;
  pitch: number;
  roll: number;
}

export interface Pose {
  root: RootTransform;
  joints: Readonly<Record<JointId, number>>;
}

export interface SegmentTransform {
  position: Point;
  quaternion: Quat;
}

export type SkeletonTransforms = Readonly<Record<SegmentId, SegmentTransform>>;

export interface MotionChoices {
  fit: FitId;
  gait: GaitId;
  kneeBend: number | null;
}

export interface PartPose {
  position: Point;
  quaternion: Quat;
}

export interface KneeReading {
  angle: number;
  actuatorLength: number;
  rodExtension: number;
  screwTurns: number;
  legLoad: number;
  pushLinkage: number;
  pushLever: number;
}

export interface BalanceReading {
  com: Point;
  cop: Point;
  copLeft: Point | null;
  copRight: Point | null;
  leftDown: boolean;
  rightDown: boolean;
  leftShare: number;
  groundLeft: number;
  groundRight: number;
  lead: number;
}

export interface GripReading {
  holding: boolean;
  squeeze: number;
  need: number;
  slipping: boolean;
  partWeight: number;
}

export interface FitReading {
  place: PartPlace;
  part: PartPose;
  fitted: boolean;
  upperOnPin: boolean;
  rodOnPin: boolean;
}

export interface UnfinishedReading {
  pose: Pose;
  skeleton: SkeletonTransforms;
  knee: KneeReading;
  light: number;
}

export interface RobotReading {
  phase: PhaseId;
  seconds: number;
  choices: MotionChoices;
  pose: Pose;
  skeleton: SkeletonTransforms;
  knee: KneeReading;
  balance: BalanceReading;
  grip: GripReading;
  fit: FitReading;
  unfinished: UnfinishedReading;
  fingerClose: number;
}

export interface ShellState {
  share: number;
  instant: boolean;
}

export interface ChaseTarget {
  position: Point;
  heading: number;
}

export interface AssemblyState {
  phase: number;
  playing: boolean;
  reading: RobotReading;
  view: ViewOptions;
  shell: ShellState;
  labelSet: LabelSet;
  focus: ActuatorFocus;
  scheme: Scheme;
}
