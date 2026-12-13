export const STOP_IDS = [
  'principal8',
  'octave4',
  'fifteenth2',
  'mixture',
  'gedackt8',
  'trumpet8',
] as const;

export type StopId = (typeof STOP_IDS)[number];

export const PIPE_STOP_IDS = ['principal8', 'gedackt8', 'trumpet8'] as const;

export type PipeStopId = (typeof PIPE_STOP_IDS)[number];

export const REGISTRATION_IDS = [...PIPE_STOP_IDS, 'full'] as const;

export type RegistrationId = (typeof REGISTRATION_IDS)[number];

export const FAMILY_IDS = ['principal', 'flute', 'reed'] as const;

export type FamilyId = (typeof FAMILY_IDS)[number];

export const INSTRUMENT_PART_IDS = [
  'case',
  'keyboard',
  'drawknobs',
  'trackers',
  'rollerboard',
  'windChest',
  'pallet',
  'spring',
  'channel',
  'slider',
  ...STOP_IDS,
] as const;

export const WIND_PART_IDS = ['blower', 'reservoir', 'weights', 'regulator', 'trunk'] as const;

export const MOUTH_PART_IDS = [
  'foot',
  'languid',
  'flueSlit',
  'jet',
  'upperLip',
  'lowerLip',
  'mouthBody',
] as const;

export const BENCH_PART_IDS = [
  'openPipe',
  'stoppedPipe',
  'stopper',
  'reedPipe',
  'tongue',
  'shallot',
  'tuningWire',
] as const;

export const PART_IDS = [
  ...INSTRUMENT_PART_IDS,
  ...WIND_PART_IDS,
  ...MOUTH_PART_IDS,
  ...BENCH_PART_IDS,
] as const;

export type PartId = (typeof PART_IDS)[number];

export const PHASE_IDS = ['press', 'wind', 'speak', 'hold', 'release'] as const;

export type PhaseId = (typeof PHASE_IDS)[number];

export const PRESET_IDS = ['instrument', 'wind', 'action', 'pipe', 'length', 'stops'] as const;

export type PresetId = (typeof PRESET_IDS)[number];

export const STOP_ACTION_IDS = {
  principal8: 'stopPrincipal8',
  octave4: 'stopOctave4',
  fifteenth2: 'stopFifteenth2',
  mixture: 'stopMixture',
  gedackt8: 'stopGedackt8',
  trumpet8: 'stopTrumpet8',
} as const satisfies Record<StopId, string>;

export const CHAPTER_ACTION_IDS = [
  'key',
  'sound',
  'blower',
  'pipe',
  ...STOP_IDS.map((stop) => STOP_ACTION_IDS[stop]),
] as const;

export type ChapterActionId = (typeof CHAPTER_ACTION_IDS)[number];

export const KEY_OPTION_IDS = ['hold', 'release'] as const;

export type KeyOptionId = (typeof KEY_OPTION_IDS)[number];

export const SWITCH_OPTION_IDS = ['on', 'off'] as const;

export type SwitchOptionId = (typeof SWITCH_OPTION_IDS)[number];

export const PIPE_STAGE_IDS = [
  'noFlue',
  'noWind',
  'waiting',
  'filling',
  'noisy',
  'building',
  'steady',
  'ending',
] as const;

export type PipeStageId = (typeof PIPE_STAGE_IDS)[number];

export const PITCH_NAMES = [
  'c',
  'cSharp',
  'd',
  'dSharp',
  'e',
  'f',
  'fSharp',
  'g',
  'gSharp',
  'a',
  'aSharp',
  'b',
] as const;

export type PitchName = (typeof PITCH_NAMES)[number];

export const VIEW_IDS = ['sound', 'wind', 'cutaway', 'labels'] as const;

export type ViewId = (typeof VIEW_IDS)[number];

export type ViewOptions = Record<ViewId, boolean>;

export const CAMERA_VIEW_IDS = ['organ', 'wind', 'action', 'mouth', 'bench', 'chest'] as const;

export type CameraView = (typeof CAMERA_VIEW_IDS)[number];

export const REGION_IDS = CAMERA_VIEW_IDS;

export type RegionId = CameraView;

export const STATION_IDS = ['organ', 'mouth', 'bench'] as const;

export type StationId = (typeof STATION_IDS)[number];

export interface KeyPipe {
  id: string;
  stop: StopId;
  rank: number;
  family: FamilyId;
  ratio: number;
  hz: number;
}

export interface PipeSpeech extends KeyPipe {
  fed: number;
  level: number;
  noise: number;
}

export interface SpeechReading {
  keyDip: number;
  palletOpen: number;
  channelWind: number;
  reservoirLift: number;
  regulatorOpen: number;
  pipes: readonly PipeSpeech[];
  mouth: PipeSpeech | null;
}

export interface AssemblyState extends SpeechReading {
  phase: number;
  note: number;
  stops: readonly StopId[];
  blower: boolean;
  windMm: number;
  view: ViewOptions;
  station: StationId;
  section: boolean;
}
