export const PART_IDS = [
  'booster',
  'gridFins',
  'boosterCatchPoints',
  'boosterEngines',
  'ship',
  'shipFlaps',
  'heatShield',
  'shipCatchPoints',
  'shipEngines',
  'tower',
  'carriage',
  'arms',
  'catchBeams',
  'launchMount',
  'plume',
  'forceArrows',
  'path',
  'site',
] as const;

export type PartId = (typeof PART_IDS)[number];

export const LABEL_PRIORITY: readonly PartId[] = [
  'boosterCatchPoints',
  'shipCatchPoints',
  'gridFins',
  'catchBeams',
  'arms',
  'boosterEngines',
  'shipEngines',
  'plume',
  'shipFlaps',
  'heatShield',
  'carriage',
  'forceArrows',
  'path',
  'launchMount',
  'booster',
  'ship',
  'tower',
  'site',
];

export const BOOSTER_PART_IDS = [
  'booster',
  'gridFins',
  'boosterCatchPoints',
  'boosterEngines',
] as const;

export const SHIP_PART_IDS = [
  'ship',
  'shipFlaps',
  'heatShield',
  'shipCatchPoints',
  'shipEngines',
] as const;

export const PHASE_IDS = [
  'fall',
  'brake',
  'trim',
  'steer',
  'close',
  'hang',
  'orbit',
  'bellyFlop',
  'flip',
  'approach',
  'shipClose',
  'shipHang',
] as const;

export type PhaseId = (typeof PHASE_IDS)[number];

export const MOMENT_IDS = [
  'relight',
  'fiveEngines',
  'threeEngines',
  'armsClose',
  'caught',
  'flipStart',
  'upright',
  'twoEngines',
  'shipArmsClose',
  'shipCaught',
] as const;

export type MomentId = (typeof MOMENT_IDS)[number];

export const PRESET_IDS = ['why', 'fall', 'burn', 'arms', 'weight', 'ship', 'burnBay'] as const;

export type PresetId = (typeof PRESET_IDS)[number];

export const CHAPTER_ACTION_IDS = ['vehicle', 'moment', 'engines', 'framing'] as const;

export type ChapterActionId = (typeof CHAPTER_ACTION_IDS)[number];

export const VEHICLE_IDS = ['booster', 'ship'] as const;

export type VehicleId = (typeof VEHICLE_IDS)[number];

export const BURN_ENGINE_IDS = ['13', '5', '3'] as const;

export type BurnEnginesId = (typeof BURN_ENGINE_IDS)[number];

export const FRAMING_IDS = ['plume', 'bay'] as const;

export type FramingId = (typeof FRAMING_IDS)[number];

export const VIEW_IDS = ['forces', 'path', 'arms', 'labels'] as const;

export type ViewId = (typeof VIEW_IDS)[number];

export type ViewOptions = Record<ViewId, boolean>;

export const CAMERA_VIEW_IDS = [
  'towerWide',
  'fallChase',
  'burnChase',
  'bayLow',
  'armsWide',
  'catchClose',
  'flipChase',
] as const;

export type CameraView = (typeof CAMERA_VIEW_IDS)[number];

export const REGION_IDS = ['site', 'tower', 'catchZone', 'catchPoint', 'vehicle'] as const;

export type RegionId = (typeof REGION_IDS)[number];

export const ANCHOR_IDS = [
  'vehicle',
  'engines',
  'catchPoint',
  'beam',
  'towerTop',
  'mount',
] as const;

export type AnchorId = (typeof ANCHOR_IDS)[number];

export type Point = readonly [x: number, y: number, z: number];

export interface ArmsReading {
  beamTop: number;
  open: number;
  pusher: number;
  sled: number;
}

export interface ForceReading {
  weight: number;
  air: number;
  engines: number;
  arms: number;
}

export interface LoadReading {
  lowT: number;
  highT: number;
  share: number;
}

export interface VehicleReading {
  id: VehicleId;
  visible: boolean;
  catchCentre: Point;
  tilt: number;
  speed: number;
  heightAboveArms: number;
  timeToCatch: number;
  throttles: readonly number[];
  enginesLit: number;
  flaps: number;
  caught: boolean;
}

export interface RunReading {
  phase: PhaseId;
  clock: number;
  inOrbit: boolean;
  vehicle: VehicleReading;
  arms: ArmsReading;
  forces: ForceReading;
  load: LoadReading;
}

export interface ChaseTarget {
  position: Point;
  heading: number;
  pitch: number;
  roll: number;
  span: number;
}

export interface AssemblyState {
  phase: number;
  playing: boolean;
  run: RunReading;
  view: ViewOptions;
}
