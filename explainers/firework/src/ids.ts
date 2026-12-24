export const PART_IDS = [
  'casing',
  'stars',
  'innerStars',
  'burstCharge',
  'sheet',
  'fuse',
  'ember',
  'shell',
  'tube',
  'liftCharge',
  'gas',
  'trail',
  'firstColour',
  'secondColour',
  'burnFront',
] as const;

export type PartId = (typeof PART_IDS)[number];

export const LABEL_PRIORITY: readonly PartId[] = [
  'ember',
  'stars',
  'burnFront',
  'secondColour',
  'firstColour',
  'fuse',
  'burstCharge',
  'sheet',
  'innerStars',
  'casing',
  'gas',
  'shell',
  'tube',
  'liftCharge',
  'trail',
];

export const LEFT_LABEL_PARTS: readonly PartId[] = [
  'casing',
  'burstCharge',
  'innerStars',
  'tube',
  'firstColour',
];

export const PHASE_IDS = ['packed', 'launch', 'climb', 'burst', 'change', 'fade'] as const;

export type PhaseId = (typeof PHASE_IDS)[number];

export const BEAT_IDS = ['packed', 'launch', 'climb', 'crack', 'open', 'change', 'fade'] as const;

export type BeatId = (typeof BEAT_IDS)[number];

export const MOMENT_IDS = [
  'inTube',
  'leavesTube',
  'climbing',
  'caseBreaks',
  'starsLit',
  'ballOpen',
  'colourChange',
  'lastLight',
] as const;

export type MomentId = (typeof MOMENT_IDS)[number];

export const PRESET_IDS = ['box', 'launch', 'fuse', 'round', 'star', 'pattern'] as const;

export type PresetId = (typeof PRESET_IDS)[number];

export const CHAPTER_ACTION_IDS = [
  'moment',
  'cut',
  'tint',
  'air',
  'packing',
  'angle',
  'finale',
] as const;

export type ChapterActionId = (typeof CHAPTER_ACTION_IDS)[number];

export const PACKING_IDS = ['ball', 'double', 'ring', 'heart', 'smiley', 'star', 'spiral'] as const;

export type PackingId = (typeof PACKING_IDS)[number];

export const AIR_IDS = ['on', 'off'] as const;

export type AirId = (typeof AIR_IDS)[number];

export const ANGLE_IDS = ['front', 'side'] as const;

export type AngleId = (typeof ANGLE_IDS)[number];

export const CUT_OPTION_IDS = ['outside', 'inside'] as const;

export type CutOptionId = (typeof CUT_OPTION_IDS)[number];

export const TINT_OPTION_IDS = ['plain', 'coloured'] as const;

export type TintOptionId = (typeof TINT_OPTION_IDS)[number];

export const OUTCOME_IDS = ['early', 'near', 'late'] as const;

export type BurstOutcome = (typeof OUTCOME_IDS)[number];

export const VIEW_IDS = ['cut', 'tint', 'labels'] as const;

export type ViewId = (typeof VIEW_IDS)[number];

export type ViewOptions = Record<ViewId, boolean>;

export const CAMERA_VIEW_IDS = [
  'bench',
  'tube',
  'ride',
  'shore',
  'sky',
  'skyWide',
  'pair',
  'starPair',
  'finale',
] as const;

export type CameraView = (typeof CAMERA_VIEW_IDS)[number];

export const SET_IDS = ['bench', 'tube', 'sky'] as const;

export type SetId = (typeof SET_IDS)[number];

export const CUT_KIND_IDS = ['stay', 'glide', 'curtain'] as const;

export type CutKind = (typeof CUT_KIND_IDS)[number];

export const AREA_SHAPE_IDS = ['tall', 'wide'] as const;

export type AreaShape = (typeof AREA_SHAPE_IDS)[number];

export const REGION_IDS = [
  'stand',
  'tubeFrame',
  'rideFrame',
  'path',
  'burst',
  'wideBurst',
  'starFrame',
  'finaleFrame',
] as const;

export type RegionId = (typeof REGION_IDS)[number];

export const ANCHOR_IDS = ['shell', 'burst', 'star'] as const;

export type AnchorId = (typeof ANCHOR_IDS)[number];

export const STAR_LAYER_IDS = ['outer', 'inner', 'pattern'] as const;

export type StarLayer = (typeof STAR_LAYER_IDS)[number];

export const PALETTE_IDS = ['ball', 'core', 'ring', 'heart'] as const;

export type PaletteId = (typeof PALETTE_IDS)[number];

export type Point = readonly [x: number, y: number, z: number];

export interface Star {
  readonly id: number;
  readonly place: Point;
  readonly direction: Point;
  readonly speed: number;
  readonly size: number;
  readonly burn: number;
  readonly changeAt: number;
  readonly layer: StarLayer;
  readonly palette: PaletteId;
}

export interface BurstConditions {
  readonly shellSpeed: number;
  readonly air: AirId;
}

export interface ShowChoices {
  packing: PackingId;
  fuse: number;
  air: AirId;
}

export interface ShellReading {
  height: number;
  speed: number;
  travel: number;
  fuseShare: number;
  lit: boolean;
  whole: boolean;
}

export interface BurstReading {
  height: number;
  shellSpeed: number;
  width: number;
  starSpeed: number;
  together: boolean;
  radiusShare: number;
  changed: number;
  glow: number;
  flash: number;
}

export interface ShowReading {
  phase: number;
  phaseId: PhaseId;
  beat: BeatId;
  clock: number | null;
  burstAge: number | null;
  shell: ShellReading;
  burst: BurstReading;
}

export interface AssemblyState extends ShowChoices {
  preset: PresetId;
  phase: number;
  finale: number | null;
  angle: AngleId;
  reading: ShowReading;
  view: ViewOptions;
}
