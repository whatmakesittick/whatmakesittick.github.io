export const PART_IDS = [
  'updraft',
  'anvil',
  'flankingLine',
  'rain',
  'windLadder',
  'tornado',
  'inflow',
  'coolAir',
  'airRing',
  'windRing',
  'wallCloud',
  'cloudBase',
  'funnel',
  'rope',
  'radarTruck',
  'highway',
  'sinkingCore',
  'subvortex',
  'dust',
  'elReno',
  'goshen',
  'roof',
  'innerRoom',
  'beam',
  'hook',
  'couplet',
] as const;

export type PartId = (typeof PART_IDS)[number];

export const LABEL_PRIORITY: readonly PartId[] = [
  'tornado',
  'funnel',
  'rope',
  'airRing',
  'windRing',
  'updraft',
  'beam',
  'hook',
  'couplet',
  'elReno',
  'goshen',
  'roof',
  'innerRoom',
  'sinkingCore',
  'subvortex',
  'wallCloud',
  'inflow',
  'coolAir',
  'windLadder',
  'anvil',
  'rain',
  'cloudBase',
  'dust',
  'radarTruck',
  'highway',
  'flankingLine',
];

export const LEFT_LABEL_PARTS: readonly PartId[] = [
  'updraft',
  'flankingLine',
  'coolAir',
  'windRing',
  'radarTruck',
  'highway',
  'innerRoom',
  'sinkingCore',
  'hook',
  'tornado',
];

export const PHASE_IDS = ['storm', 'wind', 'funnel', 'rope', 'after'] as const;

export type PhaseId = (typeof PHASE_IDS)[number];

export const MOMENT_IDS = [
  'hook',
  'beforeBirth',
  'birth',
  'windOnly',
  'lowerings',
  'hangingTip',
  'thinFunnel',
  'onGround',
  'widestTop',
  'cone',
  'strongest',
  'debris',
  'widestFoot',
  'coldAir',
  'rope',
  'gone',
] as const;

export type MomentId = (typeof MOMENT_IDS)[number];

export const SHOWN_MOMENT_IDS = ['windOnly', 'thinFunnel', 'cone'] as const;

export type ShownMomentId = (typeof SHOWN_MOMENT_IDS)[number];

export const PRESET_IDS = ['storm', 'spin', 'funnel', 'inside', 'house', 'end', 'radar'] as const;

export type PresetId = (typeof PRESET_IDS)[number];

export const WATCH_IDS = ['ride', 'end'] as const;

export type WatchId = (typeof WATCH_IDS)[number];

export const STAND_IDS = ['inside', 'outside', 'compare'] as const;

export type StandId = (typeof STAND_IDS)[number];

export const CHOSEN_STAND_IDS = ['inside', 'outside'] as const;

export const RECORD_IDS = ['goshen', 'elReno'] as const;

export type RecordId = (typeof RECORD_IDS)[number];

export const SIGNAL_IDS = ['rain', 'wind'] as const;

export type SignalId = (typeof SIGNAL_IDS)[number];

export const CHAPTER_ACTION_IDS = ['watch', 'moment', 'stand', 'record', 'signal'] as const;

export type ChapterActionId = (typeof CHAPTER_ACTION_IDS)[number];

export const CONTROL_IDS = ['shear', 'ring', 'spread', 'swirl', 'gust', 'distance'] as const;

export type ControlId = (typeof CONTROL_IDS)[number];

export const VIEW_IDS = ['clouds', 'air', 'radar', 'labels'] as const;

export type ViewId = (typeof VIEW_IDS)[number];

export type ViewOptions = Record<ViewId, boolean>;

export const CAMERA_VIEW_IDS = [
  'whole',
  'ring',
  'funnel',
  'inside',
  'beside',
  'giant',
  'house',
  'rope',
  'radar',
] as const;

export type CameraView = (typeof CAMERA_VIEW_IDS)[number];

export const REGION_IDS = CAMERA_VIEW_IDS;

export type RegionId = CameraView;

export const AREA_SHAPE_IDS = ['wide', 'tall'] as const;

export type AreaShape = (typeof AREA_SHAPE_IDS)[number];

export const SHOWN_IDS = [
  'clock',
  'otherStorm',
  'ring',
  'drierAir',
  'damperAir',
  'ownVortex',
  'elReno',
  'house',
] as const;

export type ShownId = (typeof SHOWN_IDS)[number];

export const STORM_KIND_IDS = ['ordinary', 'between', 'supercell'] as const;

export type StormKindId = (typeof STORM_KIND_IDS)[number];

export const SWIRL_KIND_IDS = ['thin', 'hollow', 'several'] as const;

export type SwirlKindId = (typeof SWIRL_KIND_IDS)[number];

export const SIGHT_IDS = ['low', 'middle', 'high'] as const;

export type SightId = (typeof SIGHT_IDS)[number];

export const RIDE_STAGE_IDS = ['grass', 'round', 'inside', 'storm', 'above'] as const;

export type RideStageId = (typeof RIDE_STAGE_IDS)[number];

export const PIECE_KIND_IDS = [
  'gutter',
  'shingles',
  'glass',
  'porch',
  'chimney',
  'garageDoor',
  'deck',
  'truss',
  'gable',
  'outerWall',
  'innerWall',
  'roomWall',
] as const;

export type PieceKind = (typeof PIECE_KIND_IDS)[number];

export type Point = readonly [x: number, y: number, z: number];

export type Direction = Point;

export type Plan = readonly [x: number, z: number];

export type Extent = readonly [min: number, max: number];

export type RegionBox = Readonly<Record<'x' | 'y' | 'z', Extent>>;

export interface Pose {
  readonly position: Point;
  readonly target: Point;
  readonly zoom: number;
}

export type LandAt = (x: number, z: number) => number;

export interface TornadoInputs {
  readonly preset: PresetId;
  readonly view: ViewOptions;
  readonly held: boolean;
  readonly shearMs: number;
  readonly ringM: number;
  readonly spreadC: number;
  readonly swirl: number;
  readonly stand: StandId;
  readonly record: RecordId;
  readonly gustKmh: number;
  readonly radarKm: number;
  readonly signal: SignalId;
  readonly rides: number;
}

export interface SunReading {
  readonly elevationDeg: number;
  readonly azimuthDeg: number;
  readonly direction: Direction;
}

export interface StormReading {
  readonly form: number;
  readonly baseM: number;
  readonly topM: number;
  readonly anvilM: number;
  readonly lean: number;
  readonly rain: number;
  readonly clearing: number;
}

export interface TornadoReading {
  readonly reach: number;
  readonly tipM: number;
  readonly body: number;
  readonly footM: number;
  readonly headM: number;
  readonly foot: Plan;
  readonly bend: Plan;
  readonly rope: number;
  readonly torn: number;
  readonly hollow: number;
  readonly sinking: number;
  readonly vortices: number;
  readonly split: number;
  readonly ringM: number;
  readonly windMs: number;
  readonly dust: number;
  readonly dustM: number;
  readonly rainWrap: number;
}

export interface AirReading {
  readonly shown: number;
  readonly warm: number;
  readonly cool: number;
  readonly shearMs: number;
  readonly ladder: boolean;
}

export interface RingReading {
  readonly radiusM: number;
  readonly speedMs: number;
  readonly highM: number;
  readonly turnSeconds: number;
}

export interface BeamReading {
  readonly distanceKm: number;
  readonly centreM: number;
  readonly bottomM: number;
  readonly topM: number;
  readonly widthM: number;
  readonly sight: SightId;
}

export interface RadarReading extends BeamReading {
  readonly signal: SignalId;
  readonly minute: number;
  readonly slab: boolean;
  readonly ground: boolean;
}

export interface HouseReading {
  readonly gustKmh: number;
  readonly degree: number;
}

export interface PaceReading {
  readonly storm: number;
  readonly tornado: number;
}

export interface AssemblyState {
  readonly view: CameraView;
  readonly shown: ShownId;
  readonly phase: PhaseId;
  readonly unit: number;
  readonly minutes: number;
  readonly glass: number;
  readonly storm: StormReading;
  readonly tornado: TornadoReading;
  readonly air: AirReading;
  readonly ring: RingReading | null;
  readonly radar: RadarReading;
  readonly house: HouseReading | null;
  readonly sun: SunReading;
  readonly pace: PaceReading;
  readonly rides: number;
  readonly ride: number | null;
}
