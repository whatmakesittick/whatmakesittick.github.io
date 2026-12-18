export const PART_IDS = [
  'cutterhead',
  'cutters',
  'slurryChamber',
  'airCushion',
  'mainDrive',
  'shield',
  'jacks',
  'erector',
  'ring',
  'keySegment',
  'tailSeal',
  'grout',
  'slurryPipes',
  'gantries',
  'river',
  'ground',
  'portal',
  'shaft',
  'forceArrows',
] as const;

export type PartId = (typeof PART_IDS)[number];

export const LABEL_PRIORITY: readonly PartId[] = [
  'keySegment',
  'airCushion',
  'tailSeal',
  'grout',
  'cutters',
  'jacks',
  'erector',
  'slurryChamber',
  'portal',
  'cutterhead',
  'forceArrows',
  'ring',
  'mainDrive',
  'slurryPipes',
  'shield',
  'gantries',
  'river',
  'shaft',
  'ground',
];

export const PHASE_IDS = [
  'push',
  'build',
  'climb',
  'lastMetres',
  'breakthrough',
  'intoShaft',
] as const;

export type PhaseId = (typeof PHASE_IDS)[number];

export const MOMENT_IDS = [
  'keyIn',
  'ringClosed',
  'firstDust',
  'bulge',
  'cracks',
  'firstFall',
  'groundGone',
  'headThrough',
] as const;

export type MomentId = (typeof MOMENT_IDS)[number];

export const CHAPTER_IDS = [
  'cutterhead',
  'pressure',
  'push',
  'ring',
  'tail',
  'breakthrough',
] as const;

export type ChapterId = (typeof CHAPTER_IDS)[number];

export const PRESET_IDS = [...CHAPTER_IDS, 'long', 'shaftTop', 'behindHead'] as const;

export type PresetId = (typeof PRESET_IDS)[number];

export const CHAPTER_ACTION_IDS = ['moment', 'framing', 'soil', 'pressure'] as const;

export type ChapterActionId = (typeof CHAPTER_ACTION_IDS)[number];

export const FRAMING_IDS = ['tail', 'long', 'breakthrough', 'shaftTop', 'behindHead'] as const;

export type FramingId = (typeof FRAMING_IDS)[number];

export const SOIL_IDS = ['sand', 'silt', 'clay'] as const;

export type SoilId = (typeof SOIL_IDS)[number];

export const PRESSURE_IDS = ['low', 'right', 'high'] as const;

export type PressureId = (typeof PRESSURE_IDS)[number];

export const FACE_STATE_IDS = ['low', 'inside', 'high', 'released', 'open'] as const;

export type FaceState = (typeof FACE_STATE_IDS)[number];

export const LAYER_IDS = ['crust', 'silt', 'deep'] as const;

export type LayerId = (typeof LAYER_IDS)[number];

export const SURFACE_KIND_IDS = ['river', 'bank', 'levee', 'land'] as const;

export type SurfaceKind = (typeof SURFACE_KIND_IDS)[number];

export const SEGMENT_KIND_IDS = ['standard', 'adjacent', 'key'] as const;

export type SegmentKind = (typeof SEGMENT_KIND_IDS)[number];

export const SEGMENT_STATE_IDS = ['hidden', 'waiting', 'carried', 'placed'] as const;

export type SegmentState = (typeof SEGMENT_STATE_IDS)[number];

export const CUT_IDS = ['section', 'face', 'none'] as const;

export type CutId = (typeof CUT_IDS)[number];

export const VIEW_IDS = ['ground', 'flow', 'forces', 'labels'] as const;

export type ViewId = (typeof VIEW_IDS)[number];

export type ViewOptions = Record<ViewId, boolean>;

export const CAMERA_VIEW_IDS = [
  'faceFront',
  'sectionSide',
  'jacksClose',
  'ringBuild',
  'tailCut',
  'shaftLow',
  'longSection',
  'shaftTop',
  'behindHead',
] as const;

export type CameraView = (typeof CAMERA_VIEW_IDS)[number];

export const REGION_IDS = [
  'head',
  'column',
  'jacks',
  'ring',
  'tailSeal',
  'long',
  'portal',
  'shaft',
  'breach',
] as const;

export type RegionId = (typeof REGION_IDS)[number];

export const ANCHOR_IDS = [
  'head',
  'jacks',
  'erector',
  'key',
  'tail',
  'portal',
  'shaftFloor',
] as const;

export type AnchorId = (typeof ANCHOR_IDS)[number];

export type Point = readonly [x: number, y: number, z: number];

export interface BoxSpec {
  min: Point;
  max: Point;
}

export interface SurfaceReading {
  kind: SurfaceKind;
  groundY: number;
  waterY: number | null;
}

export interface SegmentPose {
  state: SegmentState;
  azimuth: number;
  radial: number;
  axial: number;
  z: number;
}

export interface PressureReading {
  waterKpa: number;
  minKpa: number;
  maxKpa: number;
  workingKpa: number;
  faceKpa: number;
  share: number;
  state: FaceState;
  chamberFill: number;
}

export interface FaceResponse {
  inflow: number;
  blowout: number;
}

export interface ThrustReading {
  faceMn: number;
  frictionMn: number;
  cuttingMn: number;
  totalMn: number;
}

export interface PlugReading {
  thickness: number;
  dust: number;
  bulge: number;
  crack: number;
  fallen: number;
  heap: number;
  open: boolean;
}

export interface Lump {
  position: Point;
  spin: number;
  size: number;
  landed: boolean;
}

export interface RunReading {
  phase: PhaseId;
  realSeconds: number;
  distance: number;
  travel: number;
  axisY: number;
  surface: SurfaceReading;
  headAngle: number;
  headRpm: number;
  advance: number | null;
  pace: number | null;
  overhaul: boolean;
  faceCheck: boolean;
  jackStrokes: readonly number[];
  segments: readonly SegmentPose[];
  ringsBuilt: number;
  pressure: PressureReading;
  response: FaceResponse;
  thrust: ThrustReading;
  plug: PlugReading;
  lumps: readonly Lump[];
  mud: number;
  daylight: number;
  faceSoil: SoilId;
}

export interface AssemblyState {
  phase: number;
  playing: boolean;
  run: RunReading;
  view: ViewOptions;
  cut: CutId;
  soil: SoilId;
}
