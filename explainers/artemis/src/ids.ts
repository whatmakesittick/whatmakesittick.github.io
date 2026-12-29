export const PART_IDS = [
  'orion',
  'cabin',
  'moon',
  'earth',
  'goneBoosters',
  'goneCore',
  'goneUpper',
  'goneModule',
  'goneTower',
  'hydrogenTank',
  'oxygenTank',
  'propellant',
  'hollow',
  'star',
  'igniter',
  'nozzle',
  'oxygenPipe',
  'engines',
  'hydrogenPipe',
  'engine2047',
  'engine2059',
  'engine2062',
  'engine2061',
  'boosters',
  'coreStage',
  'upperStage',
  'escapeTower',
  'launchTower',
  'module',
  'wings',
  'heatShield',
  'drogues',
  'mains',
  'firstDay',
  'flownPath',
  'seals',
  'rocketPlate',
  'groundPlate',
] as const;

export type PartId = (typeof PART_IDS)[number];

export const PHASE_IDS = [
  'fuel',
  'boost',
  'climb',
  'orbit',
  'moon',
  'home',
  'fall',
  'arrival',
] as const;

export type PhaseId = (typeof PHASE_IDS)[number];

export const RUN_KINDS = ['flight', 'kept', 'aimed'] as const;

export type RunKind = (typeof RUN_KINDS)[number];

export interface Run {
  readonly kind: RunKind;
  readonly pass: number;
}

export const MOMENT_IDS = [
  'filling',
  'full',
  'engines',
  'liftoff',
  'boosters',
  'tower',
  'cutoff',
  'core',
  'wings',
  'wingsOpen',
  'raise',
  'swing',
  'swingEnd',
  'upper',
  'push',
  'pushEnd',
  'closest',
  'module',
  'air',
  'cover',
  'drogues',
  'mains',
  'splash',
  'end',
] as const;

export type MomentId = (typeof MOMENT_IDS)[number];

export const PRESET_IDS = ['cold', 'boosters', 'core', 'keep', 'moon', 'home'] as const;

export type PresetId = (typeof PRESET_IDS)[number];

export const LOOK_IDS = ['outside', 'cut'] as const;

export type LookId = (typeof LOOK_IDS)[number];

export const SEAL_IDS = ['one', 'two'] as const;

export type SealId = (typeof SEAL_IDS)[number];

export const ENGINE_IDS = ['e2047', 'e2059', 'e2062', 'e2061'] as const;

export type EngineId = (typeof ENGINE_IDS)[number];

export const STAGING_IDS = ['drop', 'keep'] as const;

export type StagingId = (typeof STAGING_IDS)[number];

export interface RunInputs {
  readonly staging: StagingId;
  readonly pass: number;
}

export const FRAMING_IDS = ['beside', 'path'] as const;

export type FramingId = (typeof FRAMING_IDS)[number];

export const CHAPTER_ACTION_IDS = ['seal', 'engine', 'staging', 'framing'] as const;

export type ChapterActionId = (typeof CHAPTER_ACTION_IDS)[number];

export const VIEW_IDS = ['path', 'gone', 'labels'] as const;

export type ViewId = (typeof VIEW_IDS)[number];

export type ViewOptions = Record<ViewId, boolean>;

export const CAMERA_VIEW_IDS = [
  'pad',
  'climb',
  'upper',
  'orbit',
  'moon',
  'capsule',
  'chutes',
  'sea',
  'whole',
  'standing',
  'booster',
  'core',
  'engines',
  'fitting',
  'path',
] as const;

export type CameraView = (typeof CAMERA_VIEW_IDS)[number];

export const REGION_IDS = CAMERA_VIEW_IDS;

export type RegionId = CameraView;

export const AREA_SHAPE_IDS = ['wide', 'tall'] as const;

export type AreaShape = (typeof AREA_SHAPE_IDS)[number];

export const PIECE_IDS = [
  'boosterEast',
  'boosterWest',
  'tower',
  'panels',
  'core',
  'upper',
  'module',
  'cover',
] as const;

export type PieceId = (typeof PIECE_IDS)[number];

export const BRAKE_IDS = ['none', 'air', 'drogues', 'mains', 'water'] as const;

export type BrakeId = (typeof BRAKE_IDS)[number];

export const MASS_PART_IDS = [
  'boosterShells',
  'boosterFuel',
  'core',
  'hydrogen',
  'oxygen',
  'tower',
  'upper',
  'upperFuel',
  'module',
  'moduleFuel',
  'cabin',
] as const;

export type MassPartId = (typeof MASS_PART_IDS)[number];

export type Point = readonly [x: number, y: number, z: number];

export type Direction = Point;

export interface MassReading {
  readonly parts: Readonly<Record<MassPartId, number>>;
  readonly total: number;
}

export interface ThrustReading {
  readonly boostersKn: number;
  readonly coreKn: number;
  readonly share: number;
}

export interface PlaceReading {
  readonly x: number;
  readonly y: number;
  readonly moonX: number;
  readonly moonY: number;
  readonly radiusKm: number;
  readonly heightKm: number;
  readonly downrangeKm: number;
  readonly speedKmh: number;
}

export interface SkyReading {
  readonly earth: Direction;
  readonly moon: Direction;
  readonly sun: Direction;
  readonly north: Direction;
  readonly earthPole: Direction;
  readonly earthPrime: Direction;
  readonly moonFace: Direction;
  readonly axes: readonly [right: Direction, up: Direction, toViewer: Direction];
  readonly radiusKm: number;
  readonly moonKm: number;
}

export interface PoseReading {
  readonly nose: Direction;
  readonly focus: number;
  readonly lift: number;
}

export type PieceState = 'on' | 'away' | 'gone';

export interface PieceReading {
  readonly state: PieceState;
  readonly at: Point;
  readonly nose: Direction;
  readonly turn: number;
  readonly spread: number;
  readonly fade: number;
}

export interface FireReading {
  readonly engines: readonly [e2047: number, e2059: number, e2062: number, e2061: number];
  readonly boosters: number;
  readonly upper: number;
  readonly orion: number;
  readonly spread: number;
  readonly heat: number;
  readonly boosterLeft: number;
  readonly hollowRadius: number;
}

export interface PadReading {
  readonly arms: number;
  readonly water: number;
  readonly vapour: number;
  readonly groundX: number;
  readonly groundY: number;
}

export interface ChuteReading {
  readonly drogues: number;
  readonly mains: number;
  readonly slack: number;
}

export interface TrailPoint {
  readonly at: Point;
  readonly flown: boolean;
  readonly seen: boolean;
}

export type OutcomeReading =
  | { readonly kind: 'miss'; readonly missKm: number }
  | { readonly kind: 'home' }
  | { readonly kind: 'steep'; readonly angleDeg: number };

export type MapLine = readonly Point[];

export interface MapReading {
  readonly pass: number;
  readonly outcome: OutcomeReading['kind'];
  readonly orion: Point;
  readonly moon: Point;
  readonly sun: Direction;
  readonly real: MapLine;
  readonly chosen: MapLine;
  readonly neighbours: readonly MapLine[];
  readonly firstDay: MapLine;
}

export interface AssemblyState {
  view: CameraView;
  run: Run;
  unit: number;
  seconds: number;
  look: LookId;
  show: ViewOptions;
  seal: SealId;
  engine: EngineId | null;
  place: PlaceReading;
  sky: SkyReading;
  pose: PoseReading;
  mass: MassReading;
  pieces: Readonly<Record<PieceId, PieceReading>>;
  fire: FireReading;
  pad: PadReading;
  chutes: ChuteReading;
  wings: number;
  trail: readonly TrailPoint[];
  map: MapReading | null;
}
