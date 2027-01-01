export const PART_IDS = [
  'reconnection',
  'jet',
  'plasmoid',
  'solarWind',
  'magnetotail',
  'magnetopause',
  'bowShock',
  'imf',
  'earth',
  'p1',
  'p2',
  'p3',
  'p4',
  'p5',
  'oval',
  'pole',
  'pinChurchill',
  'pinTromso',
  'pinReykjavik',
  'pinEdinburgh',
  'pinBerlin',
  'pinKyiv',
  'green',
  'red',
  'violet',
  'pinkHem',
  'station',
  'airliner',
  'height100',
  'height200',
  'height300',
  'arc',
  'corona',
  'rays',
  'patch',
  'fieldLine',
  'polaris',
  'vega',
  'airglow',
  'pinGillam',
  'pinRankin',
  'pinNewYork',
  'pinTokyo',
] as const;

export type PartId = (typeof PART_IDS)[number];

export const SIGHT_IDS = ['ground', 'orbit', 'field'] as const;

export type SightId = (typeof SIGHT_IDS)[number];

export const WORLD_PARTS: Readonly<Record<SightId, readonly PartId[]>> = {
  ground: ['arc', 'corona', 'rays', 'patch', 'fieldLine', 'polaris', 'vega'],
  orbit: [
    'oval',
    'pole',
    'pinChurchill',
    'pinTromso',
    'pinReykjavik',
    'pinEdinburgh',
    'pinBerlin',
    'pinKyiv',
    'pinNewYork',
    'pinTokyo',
    'pinGillam',
    'pinRankin',
    'airglow',
    'green',
    'red',
    'violet',
    'pinkHem',
    'station',
    'airliner',
    'height100',
    'height200',
    'height300',
  ],
  field: [
    'reconnection',
    'jet',
    'plasmoid',
    'solarWind',
    'magnetotail',
    'magnetopause',
    'bowShock',
    'imf',
    'earth',
    'p1',
    'p2',
    'p3',
    'p4',
    'p5',
  ],
};

export const PRESET_IDS = ['curtains', 'colours', 'wind', 'tail', 'ring', 'watch'] as const;

export type PresetId = (typeof PRESET_IDS)[number];

export const PHASE_IDS = ['quiet', 'snap', 'firstLight', 'breakup', 'fading'] as const;

export type PhaseId = (typeof PHASE_IDS)[number];

export const EVENT_IDS = [
  'stretch',
  'snap',
  'felt',
  'firstLight',
  'flow',
  'nearSnap',
  'breakup',
  'fading',
  'calm',
] as const;

export type EventId = (typeof EVENT_IDS)[number];

export const IMF_IDS = ['south', 'north'] as const;

export type ImfId = (typeof IMF_IDS)[number];

export const MOMENT_IDS = ['snap', 'firstLight', 'breakup'] as const;

export type MomentId = (typeof MOMENT_IDS)[number];

export const STORM_IDS = ['night', 'may2024'] as const;

export type StormId = (typeof STORM_IDS)[number];

export const CITY_IDS = [
  'churchill',
  'tromso',
  'reykjavik',
  'edinburgh',
  'berlin',
  'kyiv',
  'newYork',
  'tokyo',
] as const;

export type CityId = (typeof CITY_IDS)[number];

export const CITY_PINS = {
  churchill: 'pinChurchill',
  tromso: 'pinTromso',
  reykjavik: 'pinReykjavik',
  edinburgh: 'pinEdinburgh',
  berlin: 'pinBerlin',
  kyiv: 'pinKyiv',
  newYork: 'pinNewYork',
  tokyo: 'pinTokyo',
} as const satisfies Record<CityId, PartId>;

export const FILTER_IDS = ['all', 'green', 'red', 'violet'] as const;

export type FilterId = (typeof FILTER_IDS)[number];

export const LINES_IDS = ['on', 'off'] as const;

export type LinesId = (typeof LINES_IDS)[number];

export const CAPTURE_IDS = ['eye', 'camera'] as const;

export type CaptureId = (typeof CAPTURE_IDS)[number];

export const CHAPTER_ACTION_IDS = [
  'imf',
  'moment',
  'sight',
  'storm',
  'city',
  'filter',
  'lines',
  'capture',
] as const;

export type ChapterActionId = (typeof CHAPTER_ACTION_IDS)[number];

export const VIEW_IDS = ['lines', 'labels'] as const;

export type ViewId = (typeof VIEW_IDS)[number];

export type ViewOptions = Record<ViewId, boolean>;

export const CAMERA_VIEW_IDS = ['sky', 'bay', 'ring', 'curtain', 'whole', 'tail'] as const;

export type CameraView = (typeof CAMERA_VIEW_IDS)[number];

export const PROBE_IDS = ['p1', 'p2', 'p3', 'p4', 'p5'] as const;

export type ProbeId = (typeof PROBE_IDS)[number];

export const VERDICT_IDS = ['overhead', 'north', 'low', 'red', 'none'] as const;

export type VerdictId = (typeof VERDICT_IDS)[number];

export const LOOK_IDS = ['crown', 'high', 'band', 'low', 'glow'] as const;

export type LookId = (typeof LOOK_IDS)[number];

export const EYE_IDS = ['grey', 'hint', 'green'] as const;

export type EyeId = (typeof EYE_IDS)[number];

export const PICTURE_IDS = ['faint', 'rich', 'tooBright'] as const;

export type PictureId = (typeof PICTURE_IDS)[number];

export const MOTION_IDS = ['sharp', 'soft', 'smeared'] as const;

export type MotionId = (typeof MOTION_IDS)[number];

export type Vec2 = readonly [x: number, y: number];

export type Vec3 = readonly [x: number, y: number, z: number];

export interface Site {
  readonly latitude: number;
  readonly longitude: number;
}

export interface Inputs {
  readonly sight: SightId;
  readonly imf: ImfId;
  readonly windKms: number;
  readonly kp: number | null;
  readonly city: CityId;
  readonly turned: boolean;
  readonly energyStep: number | null;
  readonly filter: FilterId;
  readonly standKm: number | null;
  readonly capture: CaptureId;
  readonly exposureStep: number | null;
  readonly preset: PresetId;
  readonly view: ViewOptions;
}

export interface BurstReading {
  readonly kilorayleigh: number;
  readonly fold: number;
  readonly curl: number;
  readonly ray: number;
  readonly energyKeV: number;
  readonly patch: number;
  readonly beads: number;
  readonly polewardKm: number;
  readonly westKm: number;
  readonly eastKm: number;
}

export interface ArcReading {
  readonly northKm: number;
  readonly weight: number;
  readonly fold: number;
  readonly energyKeV: number;
  readonly eastKm: number;
  readonly westKm: number;
  readonly seed: number;
}

export interface LightReading {
  readonly energyKeV: number | null;
  readonly filter: FilterId;
  readonly gain: number;
}

export interface PlaceReading {
  readonly standKm: number;
  readonly site: Site;
  readonly siderealDeg: number;
}

export interface CaptureReading {
  readonly mode: CaptureId | 'fitted';
  readonly seconds: number;
  readonly gain: number;
  readonly smear: number;
}

export interface RingReading {
  readonly kp: number;
  readonly night: boolean;
  readonly edge: number;
  readonly poleward: number;
  readonly strength: number;
  readonly midnightDeg: number;
  readonly midnightTurnDeg: number;
  readonly city: CityId;
  readonly turned: boolean;
}

export interface WindReading {
  readonly kms: number;
  readonly south: boolean;
  readonly noseRe: number;
  readonly shockRe: number;
  readonly travelKm: number;
}

export interface TailReading {
  readonly stretch: number;
  readonly cut: number;
  readonly island: number;
  readonly xLineRe: number;
  readonly plasmoidRe: number;
  readonly jetRe: number;
  readonly jet: number;
  readonly pulse: number;
}

export interface AssemblyState {
  readonly unit: number;
  readonly seconds: number;
  readonly playing: boolean;
  readonly sight: SightId;
  readonly view: CameraView;
  readonly lines: boolean;
  readonly burst: BurstReading;
  readonly arcs: readonly ArcReading[];
  readonly light: LightReading;
  readonly place: PlaceReading;
  readonly capture: CaptureReading;
  readonly ring: RingReading;
  readonly sun: Site;
  readonly wind: WindReading;
  readonly tail: TailReading;
}
