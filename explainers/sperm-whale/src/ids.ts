export const PART_IDS = [
  'flukes',
  'flippers',
  'blowhole',
  'lowerJaw',
  'eye',
  'spermacetiOrgan',
  'junk',
  'phonicLips',
  'airSacs',
  'skull',
  'lungs',
  'ribcage',
  'heart',
  'spine',
  'calf',
  'babysitter',
  'squid',
] as const;

export type PartId = (typeof PART_IDS)[number];

export const PHASE_IDS = ['breathe', 'descend', 'hunt', 'ascend'] as const;

export type PhaseId = (typeof PHASE_IDS)[number];

export const MOMENT_IDS = [
  'flukeUp',
  'firstClick',
  'firstBuzz',
  'deepest',
  'lastClick',
  'firstBlow',
] as const;

export type MomentId = (typeof MOMENT_IDS)[number];

export const PRESET_IDS = ['breath', 'descent', 'dark', 'nose', 'hunt', 'ascent'] as const;

export type PresetId = (typeof PRESET_IDS)[number];

export const BODY_IDS = ['skin', 'organs', 'bones'] as const;

export type BodyId = (typeof BODY_IDS)[number];

export const SOUND_IDS = ['silent', 'clicks', 'buzz'] as const;

export type SoundId = (typeof SOUND_IDS)[number];

export const NOSE_STEP_IDS = ['lips', 'back', 'bounce', 'forward', 'out'] as const;

export type NoseStepId = (typeof NOSE_STEP_IDS)[number];

export const OXYGEN_SUBJECT_IDS = ['whale', 'human'] as const;

export type OxygenSubjectId = (typeof OXYGEN_SUBJECT_IDS)[number];

export const CHAPTER_ACTION_IDS = [
  'oxygen',
  'probeDepth',
  'noseStep',
  'echoRange',
  'depthMark',
] as const;

export type ChapterActionId = (typeof CHAPTER_ACTION_IDS)[number];

export const VIEW_IDS = ['labels', 'pulses', 'sound', 'music'] as const;

export type ViewId = (typeof VIEW_IDS)[number];

export type ViewOptions = Record<Exclude<ViewId, 'music'>, boolean> & { music?: boolean };

export const CAMERA_VIEW_IDS = ['surface', 'chase', 'wide', 'head', 'hunt', 'below'] as const;

export type CameraView = (typeof CAMERA_VIEW_IDS)[number];

export const REGION_IDS = ['whale', 'head', 'chest', 'group', 'chase', 'water'] as const;

export type RegionId = (typeof REGION_IDS)[number];

export const ANCHOR_IDS = ['whale', 'head', 'group', 'squid'] as const;

export type AnchorId = (typeof ANCHOR_IDS)[number];

export interface Gait {
  amplitude: number;
  glideShare: number;
  periodS: number;
  burst: number;
}

export type ChaseStage = 'approach' | 'buzz' | 'recover';

export interface ChaseReading {
  index: number;
  stage: ChaseStage;
  presence: number;
  distanceM: number;
  azimuthRad: number;
  elevationRad: number;
  buzzProgress: number;
}

export interface BlowReading {
  index: number;
  progress: number;
}

export interface DiveReading {
  units: number;
  seconds: number;
  diveSeconds: number;
  phase: PhaseId;
  depthM: number;
  verticalMs: number;
  speedMs: number;
  travelledM: number;
  x: number;
  z: number;
  headingRad: number;
  pitchRad: number;
  rollRad: number;
  gait: Gait;
  sound: SoundId;
  clickGapS: number | null;
  chase: ChaseReading | null;
  blow: BlowReading | null;
  group: { x: number; z: number };
}

export interface AssemblyState {
  phase: number;
  playing: boolean;
  dive: DiveReading;
  body: BodyId;
  view: ViewOptions;
  chase: ChaseReading | null;
  lungDepthM: number;
  lungShare: number;
  ribFold: number;
  daylight: number;
  noseStep: NoseStepId | null;
}
