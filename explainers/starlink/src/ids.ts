export const PART_IDS = [
  'message',
  'boat',
  'london',
  'station',
  'newYork',
  'firstSatellite',
  'lastSatellite',
  'laser',
  'cable',
  'radio',
  'ladderSatellite',
  'area',
  'lowOrbit',
  'reader',
  'net',
  'antennas',
  'waves',
  'dish',
  'stack',
  'engine',
  'wings',
  'debris',
  'glow',
] as const;

export type PartId = (typeof PART_IDS)[number];

export const PHASE_IDS = ['send', 'up', 'space', 'down', 'london', 'back'] as const;

export type PhaseId = (typeof PHASE_IDS)[number];

export const STAGE_IDS = ['launch', 'climb', 'work', 'dodge', 'fall'] as const;

export type StageId = (typeof STAGE_IDS)[number];

export const RUN_IDS = ['message', 'race', 'life'] as const;

export type RunId = (typeof RUN_IDS)[number];

export const PRESET_IDS = ['dish', 'low', 'choice', 'laser', 'net', 'life'] as const;

export type PresetId = (typeof PRESET_IDS)[number];

export const ROUTE_IDS = ['ocean', 'near'] as const;

export type RouteId = (typeof ROUTE_IDS)[number];

export const ANTENNAS_IDS = ['one', 'few', 'many'] as const;

export type AntennasId = (typeof ANTENNAS_IDS)[number];

export const HEIGHT_IDS = ['low', 'middle', 'far'] as const;

export type HeightId = (typeof HEIGHT_IDS)[number];

export const RACE_IDS = ['short', 'middle', 'long'] as const;

export type RaceId = (typeof RACE_IDS)[number];

export const NET_IDS = ['one', 'orbit', 'shell', 'all'] as const;

export type NetId = (typeof NET_IDS)[number];

export const SHELL_IDS = ['mid', 'low', 'high', 'polar'] as const;

export type ShellId = (typeof SHELL_IDS)[number];

export const CHAPTER_ACTION_IDS = ['antennas', 'height', 'race', 'net', 'stage'] as const;

export type ChapterActionId = (typeof CHAPTER_ACTION_IDS)[number];

export const VIEW_IDS = ['beams', 'lasers', 'net', 'labels'] as const;

export type ViewId = (typeof VIEW_IDS)[number];

export type ViewOptions = Record<ViewId, boolean>;

export const CAMERA_VIEW_IDS = [
  'deck',
  'ladder',
  'sky',
  'route',
  'near',
  'atlantic',
  'globe',
  'stack',
  'column',
  'craft',
] as const;

export type CameraView = (typeof CAMERA_VIEW_IDS)[number];

export const REGION_IDS = CAMERA_VIEW_IDS;

export type RegionId = CameraView;

export const AREA_SHAPE_IDS = ['wide', 'tall'] as const;

export type AreaShape = (typeof AREA_SHAPE_IDS)[number];

export const SET_IDS = [
  'deck',
  'earth',
  'vessel',
  'trip',
  'race',
  'ladder',
  'reader',
  'net',
  'life',
] as const;

export type SetId = (typeof SET_IDS)[number];

export const PLACE_IDS = ['station', 'london', 'newYork'] as const;

export type PlaceId = (typeof PLACE_IDS)[number];

export const NODE_IDS = ['boat', 'first', 'relay', 'last', 'station', 'london'] as const;

export type NodeId = (typeof NODE_IDS)[number];

export const LEG_KINDS = ['wait', 'radio', 'laser', 'fibre'] as const;

export type LegKind = (typeof LEG_KINDS)[number];

export const WHERE_IDS = [
  'dish',
  'up',
  'satellite',
  'laser',
  'down',
  'station',
  'cable',
  'server',
] as const;

export type WhereId = (typeof WHERE_IDS)[number];

export type Point = readonly [x: number, y: number, z: number];

export interface Place {
  readonly latN: number;
  readonly lonE: number;
}

export interface EarthData {
  readonly coast: string;
  readonly cities: string;
}

export interface SatellitePick {
  readonly shell: ShellId;
  readonly plane: number;
  readonly place: number;
}

export interface Leg {
  readonly kind: LegKind;
  readonly where: WhereId;
  readonly from: NodeId;
  readonly to: NodeId;
  readonly km: number;
  readonly ms: number;
  readonly startMs: number;
  readonly answer: boolean;
}

export type SpanMs = readonly [startMs: number, endMs: number];

export interface PathReading {
  readonly route: RouteId;
  readonly slot: number;
  readonly satellites: readonly SatellitePick[];
  readonly points: Readonly<Partial<Record<NodeId, Point>>>;
  readonly legs: readonly Leg[];
  readonly spansMs: Readonly<Record<PhaseId, SpanMs>>;
  readonly upKm: number;
  readonly elevationDeg: number;
  readonly totalKm: number;
  readonly totalMs: number;
  readonly lightMs: number;
}

export interface MessageReading {
  readonly ms: number;
  readonly km: number;
  readonly leg: number;
  readonly share: number;
  readonly kind: LegKind;
  readonly where: WhereId;
  readonly from: NodeId;
  readonly to: NodeId;
  readonly answer: boolean;
}

export interface RaceReading {
  readonly id: RaceId;
  readonly ms: number;
  readonly spaceShare: number;
  readonly glassShare: number;
  readonly spaceMs: number;
  readonly glassMs: number;
  readonly spaceKm: number;
  readonly glassKm: number;
}

export interface LifeReading {
  readonly stage: StageId;
  readonly share: number;
  readonly heightKm: number;
  readonly x: number;
  readonly aside: number;
  readonly spread: number;
  readonly unfold: number;
  readonly thrust: number;
  readonly air: number;
  readonly debris: number;
  readonly heat: number;
  readonly burnt: number;
}

export interface AssemblyState {
  view: CameraView;
  show: ViewOptions;
  route: RouteId;
  skySeconds: number;
  path: PathReading;
  message: MessageReading;
  aimDeg: number;
  antennas: AntennasId;
  heightKm: number;
  net: NetId;
  latitude: number;
  race: RaceReading | null;
  life: LifeReading | null;
}
