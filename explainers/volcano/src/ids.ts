export const PART_IDS = [
  'upperReservoir',
  'mainReservoir',
  'conduit',
  'mantle',
  'southVent',
  'northVent',
  'southFountain',
  'northFountain',
  'plume',
  'fallout',
  'crater',
  'lavaFill',
  'cone',
  'uekahuna',
  'groundLift',
  'firstBubbles',
  'fragmentation',
  'closeUp',
  'eiffel',
  'nearZone',
  'landing',
  'pahala',
  'hilo',
  'helens',
  'pinatubo',
] as const;

export type PartId = (typeof PART_IDS)[number];

export const LABEL_PRIORITY: readonly PartId[] = [
  'upperReservoir',
  'mainReservoir',
  'fragmentation',
  'firstBubbles',
  'closeUp',
  'southFountain',
  'northFountain',
  'eiffel',
  'helens',
  'pinatubo',
  'landing',
  'pahala',
  'hilo',
  'conduit',
  'mantle',
  'uekahuna',
  'lavaFill',
  'fallout',
  'plume',
  'nearZone',
  'groundLift',
  'cone',
  'crater',
  'southVent',
  'northVent',
];

export const LEFT_LABEL_PARTS: readonly PartId[] = [
  'conduit',
  'southVent',
  'southFountain',
  'plume',
  'fallout',
  'cone',
  'eiffel',
  'firstBubbles',
  'fragmentation',
  'groundLift',
  'pahala',
  'mantle',
];

export const PHASE_IDS = ['refill', 'overflow', 'fountain', 'stop'] as const;

export type PhaseId = (typeof PHASE_IDS)[number];

export const MOMENT_IDS = [
  'firstOverflow',
  'secondOverflow',
  'start',
  'northTop',
  'peak',
  'southTop',
  'channelTurns',
  'sunset',
  'dusk',
  'collapse',
  'out',
] as const;

export type MomentId = (typeof MOMENT_IDS)[number];

export const PRESET_IDS = ['reservoir', 'gas', 'height', 'fallout', 'forecast', 'others'] as const;

export type PresetId = (typeof PRESET_IDS)[number];

export const LOOK_IDS = ['whole', 'cut'] as const;

export type LookId = (typeof LOOK_IDS)[number];

export const WATCH_IDS = ['overflow', 'froth', 'stop'] as const;

export type WatchId = (typeof WATCH_IDS)[number];

export type TimedWatchId = Exclude<WatchId, 'froth'>;

export const RECORD_IDS = ['episode42', 'episode43', 'iki1959'] as const;

export type RecordId = (typeof RECORD_IDS)[number];

export const TOWER_IDS = ['show', 'hide'] as const;

export type TowerId = (typeof TOWER_IDS)[number];

export const WIND_IDS = ['trade', 'southwest'] as const;

export type WindId = (typeof WIND_IDS)[number];

export const PIECE_KIND_IDS = ['spatter', 'cinder', 'pumice', 'reticulite', 'hair'] as const;

export type PieceKind = (typeof PIECE_KIND_IDS)[number];

export const VOLCANO_IDS = ['helens', 'pinatubo', 'kilauea'] as const;

export type VolcanoId = (typeof VOLCANO_IDS)[number];

export type ColumnId = Exclude<VolcanoId, 'kilauea'>;

export const VENT_IDS = ['south', 'north'] as const;

export type VentId = (typeof VENT_IDS)[number];

export const CHAPTER_ACTION_IDS = ['watch', 'launch', 'tower', 'wind', 'volcano'] as const;

export type ChapterActionId = (typeof CHAPTER_ACTION_IDS)[number];

export const CONTROL_IDS = ['day', 'depth', 'launch', 'piece', 'forecast'] as const;

export type ControlId = (typeof CONTROL_IDS)[number];

export const VIEW_IDS = ['ground', 'cloud', 'labels'] as const;

export type ViewId = (typeof VIEW_IDS)[number];

export type ViewOptions = Record<ViewId, boolean>;

export const CAMERA_VIEW_IDS = [
  'depths',
  'upper',
  'pipe',
  'throat',
  'fountain',
  'vents',
  'crater',
  'downwindSw',
  'downwindNe',
  'helens',
  'pinatubo',
] as const;

export type CameraView = (typeof CAMERA_VIEW_IDS)[number];

export const REGION_IDS = CAMERA_VIEW_IDS;

export type RegionId = CameraView;

export const AREA_SHAPE_IDS = ['wide', 'tall'] as const;

export type AreaShape = (typeof AREA_SHAPE_IDS)[number];

export type Point = readonly [x: number, y: number, z: number];

export type Direction = Point;

export interface VolcanoInputs {
  readonly preset: PresetId;
  readonly look: LookId;
  readonly watch: TimedWatchId | null;
  readonly depthM: number;
  readonly launchMs: number | null;
  readonly tower: TowerId;
  readonly wind: WindId;
  readonly piece: number;
  readonly volcano: VolcanoId;
  readonly view: ViewOptions;
}

export interface SunReading {
  readonly elevationDeg: number;
  readonly azimuthDeg: number;
  readonly direction: Direction;
}

export interface VentReading {
  readonly domeM: number;
  readonly spill: number;
  readonly glow: number;
  readonly flame: number;
}

export interface VentState extends VentReading {
  readonly fountainM: number;
}

export interface PlumeReading {
  readonly topM: number;
  readonly strength: number;
}

export interface FloorReading {
  readonly covered: number;
  readonly heat: number;
  readonly age: number;
  readonly channel: number;
}

export interface FrothReading {
  readonly pressureMpa: number;
  readonly share: number;
  readonly densityKgM3: number;
  readonly torn: boolean;
}

export interface FrothState extends FrothReading {
  readonly depthM: number;
}

export interface PieceReading {
  readonly kind: PieceKind;
  readonly sizeM: number;
  readonly speedMs: number;
  readonly landsM: number;
  readonly seconds: number;
  readonly onBlock: boolean;
}

export interface AssemblyState {
  view: CameraView;
  look: LookId;
  phase: PhaseId;
  unit: number;
  minutes: number;
  show: Readonly<Record<'ground' | 'cloud', boolean>>;
  sun: SunReading;
  vents: Readonly<Record<VentId, VentState>>;
  plume: PlumeReading;
  floor: FloorReading;
  tilt: number;
  fill: number;
  rising: number;
  froth: FrothState | null;
  wind: WindId;
  piece: PieceReading | null;
  tower: boolean;
  column: ColumnId | null;
}
