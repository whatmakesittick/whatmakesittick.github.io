export const PART_IDS = [
  'warmLayer',
  'thermocline',
  'coldWater',
  'seaSurface',
  'tradeWind',
  'windBurst',
  'stormClouds',
  'airLoop',
  'kelvinWave',
  'rossbyWave',
  'floats',
  'upwelling',
  'anchoveta',
  'thermometer',
  'indonesia',
  'southAmerica',
  'piura',
  'buoys',
  'argo',
  'satellite',
  'wholeOcean',
] as const;

export type PartId = (typeof PART_IDS)[number];

export const LABEL_PRIORITY: readonly PartId[] = [
  'wholeOcean',
  'kelvinWave',
  'windBurst',
  'thermocline',
  'warmLayer',
  'anchoveta',
  'piura',
  'stormClouds',
  'tradeWind',
  'upwelling',
  'floats',
  'rossbyWave',
  'thermometer',
  'argo',
  'buoys',
  'satellite',
  'airLoop',
  'coldWater',
  'southAmerica',
  'indonesia',
  'seaSurface',
];

export const LEFT_LABEL_PARTS: readonly PartId[] = [
  'warmLayer',
  'indonesia',
  'stormClouds',
  'windBurst',
  'rossbyWave',
  'floats',
  'buoys',
  'seaSurface',
  'wholeOcean',
];

export const PHASE_IDS = ['tilted', 'bursts', 'growing', 'peak', 'draining', 'snapBack'] as const;

export type PhaseId = (typeof PHASE_IDS)[number];

export const MOMENT_IDS = ['peak', 'layerThin', 'tradesReturn', 'laNina'] as const;

export type MomentId = (typeof MOMENT_IDS)[number];

export const PRESET_IDS = ['tilt', 'cold', 'wave', 'loop', 'storms', 'ending'] as const;

export type PresetId = (typeof PRESET_IDS)[number];

export const YEAR_IDS = ['normal', 'el-nino', 'la-nina'] as const;

export type YearId = (typeof YEAR_IDS)[number];

export const WAVES_IDS = ['one', 'series'] as const;

export type WavesId = (typeof WAVES_IDS)[number];

export const RUN_IDS = ['event', 'oneWave', 'normal', 'laNina', 'wind'] as const;

export type RunId = (typeof RUN_IDS)[number];

export const LINK_IDS = ['trades', 'upwelling', 'surface', 'storms'] as const;

export type LinkId = (typeof LINK_IDS)[number];

export const PLACE_IDS = ['piura', 'indonesia', 'atlantic', 'world'] as const;

export type PlaceId = (typeof PLACE_IDS)[number];

export const SHAPE_IDS = ['stretched', 'real'] as const;

export type ShapeId = (typeof SHAPE_IDS)[number];

export const CHAPTER_ACTION_IDS = ['shape', 'year', 'waves', 'link', 'place', 'moment'] as const;

export type ChapterActionId = (typeof CHAPTER_ACTION_IDS)[number];

export const VIEW_IDS = ['wind', 'clouds', 'temperature', 'trueShape', 'labels'] as const;

export type ViewId = (typeof VIEW_IDS)[number];

export type ViewOptions = Record<ViewId, boolean>;

export const EXTRA_IDS = ['floats', 'thermometer', 'airLoop', 'kit'] as const;

export type ExtraId = (typeof EXTRA_IDS)[number];

export type Extras = Record<ExtraId, boolean>;

export const CAMERA_VIEW_IDS = [
  'tank',
  'coast',
  'crossing',
  'sky',
  'storms',
  'watch',
  'west',
  'sheet',
] as const;

export type CameraView = (typeof CAMERA_VIEW_IDS)[number];

export const REGION_IDS = CAMERA_VIEW_IDS;

export type RegionId = CameraView;

export const AREA_SHAPE_IDS = ['wide', 'tall'] as const;

export type AreaShape = (typeof AREA_SHAPE_IDS)[number];

export const WAVE_KIND_IDS = ['kelvin', 'rossby'] as const;

export type WaveKind = (typeof WAVE_KIND_IDS)[number];

export type Point = readonly [x: number, y: number, z: number];

export interface OceanChoices {
  year: YearId;
  waves: WavesId;
  wind: number | null;
}

export interface PulseReading {
  kind: WaveKind;
  lonE: number;
  amplitudeM: number;
}

export interface BurstReading {
  lonE: number;
  strength: number;
}

export interface StormReading {
  lonE: number;
  halfWidthDeg: number;
  topKm: number;
  shift: number;
}

export interface FishReading {
  amount: number;
  depthM: number;
  south: number;
}

export interface OceanReading {
  run: RunId;
  month: number;
  anomalyC: number;
  eastDepthM: number;
  eastMeanM: number;
  tiltM: number;
  levelTiltCm: number;
  deepeningM: number;
  coastC: number;
  risingC: number;
  warmEdgeShiftKm: number;
  tradeMs: number;
  upwelling: number;
  coastRain: number;
  islandRain: number;
  burst: BurstReading;
  storms: StormReading;
  fish: FishReading;
  pulses: PulseReading[];
  depthM: Float32Array;
  kelvinM: Float32Array;
  rossbyM: Float32Array;
  levelCm: Float32Array;
  surfaceC: Float32Array;
  windMs: Float32Array;
  floatsE: Float32Array;
}

export interface KitReading {
  argoDepthM: number;
  satelliteX: number;
}

export interface AssemblyState {
  ocean: OceanReading;
  kit: KitReading;
  extras: Extras;
  view: ViewOptions;
}
