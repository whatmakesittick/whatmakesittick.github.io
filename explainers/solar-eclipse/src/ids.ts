export const PART_IDS = [
  'spot',
  'moon',
  'earth',
  'umbra',
  'penumbra',
  'probe',
  'pinTarifa',
  'pinLuxor',
  'pinMecca',
  'pinLeon',
  'pinMadrid',
  'pinParis',
  'pinBerlin',
  'pinKyiv',
  'trackNow',
  'trackLast',
  'orbit',
  'sunLine',
  'moonFebruary',
  'moonAugust',
  'corona',
  'diamond',
  'bead',
  'pinkRim',
  'prominence',
  'streamer',
  'moonDisc',
  'sunDisc',
  'glow',
  'venus',
  'jupiter',
  'mercury',
  'lighthouse',
  'morocco',
  'spain',
  'crescents',
  'sirius',
  'saturn',
  'groundSun',
] as const;

export type PartId = (typeof PART_IDS)[number];

export const SIGHT_IDS = ['space', 'ground', 'sun'] as const;

export type SightId = (typeof SIGHT_IDS)[number];

export const MONTH_IDS = [
  'jan7',
  'feb6',
  'mar8',
  'apr6',
  'may6',
  'jun4',
  'jul4',
  'aug2',
  'aug31',
  'sep30',
  'oct29',
  'nov28',
  'dec27',
] as const;

export type MonthId = (typeof MONTH_IDS)[number];

export const EVENT_IDS = [...MONTH_IDS, 'last'] as const;

export type EventId = (typeof EVENT_IDS)[number];

export const DATE_IDS = ['aug2', 'feb6'] as const;

export type DateId = (typeof DATE_IDS)[number];

export const TRACK_IDS = ['last', 'aug2'] as const;

export type TrackId = (typeof TRACK_IDS)[number];

export const CITY_IDS = [
  'tarifa',
  'luxor',
  'mecca',
  'leon',
  'madrid',
  'paris',
  'berlin',
  'kyiv',
] as const;

export type CityId = (typeof CITY_IDS)[number];

export const PLACE_IDS = [...CITY_IDS, 'atlantic'] as const;

export type PlaceId = (typeof PLACE_IDS)[number];

export const DISTANCE_IDS = ['near', 'true'] as const;

export type DistanceId = (typeof DISTANCE_IDS)[number];

export const GAZE_IDS = ['sky', 'floor'] as const;

export type GazeId = (typeof GAZE_IDS)[number];

export const GLASSES_IDS = ['off', 'on'] as const;

export type GlassesId = (typeof GLASSES_IDS)[number];

export const MOMENT_IDS = ['beads', 'diamond', 'crown', 'back'] as const;

export type MomentId = (typeof MOMENT_IDS)[number];

export const PRESET_IDS = ['shadow', 'discs', 'months', 'track', 'ground', 'corona'] as const;

export type PresetId = (typeof PRESET_IDS)[number];

export const CHAPTER_ACTION_IDS = [
  'distance',
  'date',
  'place',
  'track',
  'gaze',
  'glasses',
  'moment',
] as const;

export type ChapterActionId = (typeof CHAPTER_ACTION_IDS)[number];

export const VIEW_IDS = ['track', 'glasses', 'labels'] as const;

export type ViewId = (typeof VIEW_IDS)[number];

export type ViewOptions = Record<ViewId, boolean>;

export const PHASE_IDS = [
  'outer',
  'atlantic',
  'africa',
  'arabia',
  'spot',
  'leave',
  'miss',
  'bite',
  'thin',
  'dark',
  'ring',
  'back',
] as const;

export type PhaseId = (typeof PHASE_IDS)[number];

export const RUN_KINDS = ['world', 'local'] as const;

export type RunKind = (typeof RUN_KINDS)[number];

export interface Run {
  readonly kind: RunKind;
  readonly event: EventId;
  readonly place: PlaceId;
  readonly moonKm: number | null;
}

export const SPACE_VIEW_IDS = [
  'shadow',
  'far',
  'months',
  'probe',
  'spot',
  'place',
  'globe',
] as const;

export type SpaceView = (typeof SPACE_VIEW_IDS)[number];

export const GROUND_VIEW_IDS = ['horizon', 'floor'] as const;

export type GroundView = (typeof GROUND_VIEW_IDS)[number];

export const SUN_VIEW_IDS = ['disc', 'edge', 'crown'] as const;

export type SunView = (typeof SUN_VIEW_IDS)[number];

export const CAMERA_VIEW_IDS = [...SPACE_VIEW_IDS, ...GROUND_VIEW_IDS, ...SUN_VIEW_IDS] as const;

export type CameraView = (typeof CAMERA_VIEW_IDS)[number];

export type EclipseKind = 'total' | 'ring' | 'partial' | 'none';

export type EyesId = 'on' | 'off' | 'set';

export type WhereId = 'dark' | 'pale' | 'outside';

export type Vec2 = readonly [x: number, y: number];

export type Vec3 = readonly [x: number, y: number, z: number];

export interface Inputs {
  readonly sight: SightId;
  readonly event: EventId;
  readonly place: PlaceId;
  readonly pinned: boolean;
  readonly moonKm: number | null;
  readonly distance: DistanceId;
  readonly probeKm: number | null;
  readonly gaze: GazeId;
  readonly exposure: number;
  readonly preset: PresetId;
  readonly view: ViewOptions;
}

export interface Shadow {
  readonly x: number;
  readonly y: number;
  readonly d: number;
  readonly l1: number;
  readonly l2: number;
  readonly mu: number;
  readonly tanF1: number;
  readonly tanF2: number;
}

export interface Axes {
  readonly pole: Vec3;
  readonly prime: Vec3;
  readonly east90: Vec3;
}

export interface LocalBasis {
  readonly east: Vec3;
  readonly north: Vec3;
  readonly up: Vec3;
}

export interface Spot {
  readonly at: Vec3;
  readonly latitude: number;
  readonly longitude: number;
  readonly widthKm: number;
  readonly dark: boolean;
}

export interface Probe {
  readonly km: number;
  readonly at: Vec3 | null;
  readonly offset: Vec2;
  readonly ratio: number;
  readonly covered: number;
  readonly where: WhereId;
}

export interface LocalLook {
  readonly ut: number;
  readonly kind: EclipseKind;
  readonly ratio: number;
  readonly separation: number;
  readonly offset: Vec2;
  readonly covered: number;
  readonly left: number;
  readonly altitudeDeg: number;
  readonly azimuthDeg: number;
  readonly dark: boolean;
  readonly eyes: EyesId;
}

export interface SpaceReading {
  readonly event: EventId;
  readonly shadow: Shadow;
  readonly axes: Axes;
  readonly moon: { readonly x: number; readonly y: number; readonly distance: number };
  readonly distance: DistanceId;
  readonly spot: Spot | null;
  readonly heading: Vec3 | null;
  readonly pin: { readonly place: CityId; readonly at: Vec3 } | null;
  readonly probe: Probe | null;
  readonly months: MonthsReading | null;
  readonly tracks: { readonly shown: boolean; readonly chosen: EventId };
}

export interface MonthsReading {
  readonly chosen: MonthId | null;
  readonly roll: number;
  readonly node: number;
  readonly ring: number;
}

export const SKY_BODY_IDS = [
  'venus',
  'mercury',
  'jupiter',
  'saturn',
  'sirius',
  'regulus',
  'procyon',
  'pollux',
  'castor',
  'capella',
  'aldebaran',
  'betelgeuse',
  'rigel',
] as const;

export type SkyBodyId = (typeof SKY_BODY_IDS)[number];

export interface SkyBody {
  readonly id: SkyBodyId;
  readonly azimuthDeg: number;
  readonly altitudeDeg: number;
  readonly magnitude: number;
  readonly shown: number;
}

export interface GroundReading {
  readonly look: LocalLook;
  readonly shadow: Shadow;
  readonly stand: Vec3;
  readonly basis: LocalBasis;
  readonly bodies: readonly SkyBody[];
  readonly lamp: number;
  readonly brightness: number;
  readonly glasses: boolean;
}

export interface SunReading {
  readonly look: LocalLook;
  readonly zenithAngle: number;
  readonly contacts: { readonly second: number; readonly third: number } | null;
  readonly filter: boolean;
  readonly exposure: number;
  readonly outline: boolean;
}

export interface AssemblyState {
  readonly run: Run;
  readonly unit: number;
  readonly ut: number;
  readonly view: CameraView;
  readonly sight: SightId;
  readonly space: SpaceReading | null;
  readonly ground: GroundReading | null;
  readonly sun: SunReading | null;
}
