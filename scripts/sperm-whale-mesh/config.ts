export const SOURCE_FILE = '../planning/sperm-whale-assets/sperm_whale_interior.glb';
export const BODY_OUTPUT_FILE = 'explainers/sperm-whale/src/scene/parts/whale/whaleMesh.data.ts';
export const ANATOMY_OUTPUT_FILE =
  'explainers/sperm-whale/src/scene/parts/anatomy/anatomyMesh.data.ts';
export const BODY_TYPE_IMPORT = './meshData';
export const ANATOMY_TYPE_IMPORT = '../whale/meshData';

export const SOURCE_UNITS_PER_METRE = 100;
export const TARGET_LENGTH_M = 12;
export const TARGET_VOLUME_M3 = 14.6;
export const TARGET_EYE_SHARE = 0.215;
export const TARGET_HEAD_SHARE = 0.274;
export const SKIN_ID = 'skin';
export const EYE_ID = 'eyes';
export const CONDYLE_ID = 'skull';
export const AIRWAY_SOURCE_ID = 'breathing';
export const RIBS_ID = 'ribs';
export const LUNGS_ID = 'lungs';
export const AIRWAY_ID = 'airway';

export interface SourceEntry {
  readonly id: string;
  readonly source: string;
}

export const SOURCES: readonly SourceEntry[] = [
  { id: SKIN_ID, source: 'body01Shape' },
  { id: EYE_ID, source: 'eyesShape1' },
  { id: CONDYLE_ID, source: 'cranium01Shape' },
  { id: 'jaw', source: 'lower_jaw01Shape' },
  { id: 'spine', source: 'spine01Shape' },
  { id: RIBS_ID, source: 'rib_cage01Shape' },
  { id: 'shoulderBlades', source: 'shoulderblades01Shape' },
  { id: 'flipperBones', source: 'flippers01Shape' },
  { id: AIRWAY_SOURCE_ID, source: 'breathing_digestive01Shape' },
  { id: 'heart', source: 'heart01Shape' },
  { id: 'spermacetiOrgan', source: 'spermacerti_organ01Shape' },
  { id: 'junk', source: 'melon01Shape' },
  { id: 'liver', source: 'liver01Shape' },
  { id: 'spleen', source: 'spleen01Shape' },
  { id: 'kidneys', source: 'kidneys01Shape' },
  { id: 'intestines', source: 'intestines01Shape' },
  { id: 'pancreas', source: 'pancreas01Shape' },
  { id: 'gallbladder', source: 'gallbladder01Shape' },
];

export type Chunk = 'body' | 'anatomy';
export type TriangleCodec = 'varint' | 'meshopt';

export interface PartEntry {
  readonly id: string;
  readonly chunk: Chunk;
  readonly targetVertices?: number;
}

export const PARTS: readonly PartEntry[] = [
  { id: SKIN_ID, chunk: 'body' },
  { id: EYE_ID, chunk: 'body' },
  { id: CONDYLE_ID, chunk: 'anatomy', targetVertices: 1200 },
  { id: 'jaw', chunk: 'anatomy', targetVertices: 1200 },
  { id: 'spine', chunk: 'anatomy', targetVertices: 2500 },
  { id: RIBS_ID, chunk: 'anatomy', targetVertices: 2000 },
  { id: 'shoulderBlades', chunk: 'anatomy' },
  { id: 'flipperBones', chunk: 'anatomy', targetVertices: 1200 },
  { id: AIRWAY_ID, chunk: 'anatomy', targetVertices: 1000 },
  { id: LUNGS_ID, chunk: 'anatomy', targetVertices: 1000 },
  { id: 'stomachs', chunk: 'anatomy', targetVertices: 500 },
  { id: 'heart', chunk: 'anatomy' },
  { id: 'spermacetiOrgan', chunk: 'anatomy' },
  { id: 'junk', chunk: 'anatomy' },
  { id: 'liver', chunk: 'anatomy' },
  { id: 'spleen', chunk: 'anatomy' },
  { id: 'kidneys', chunk: 'anatomy' },
  { id: 'intestines', chunk: 'anatomy' },
  { id: 'pancreas', chunk: 'anatomy' },
  { id: 'gallbladder', chunk: 'anatomy' },
];

export const NECK_SHARE = 0.27;
export const TRUNK_JOINT_SHARES = [
  NECK_SHARE,
  0.36,
  0.45,
  0.53,
  0.6,
  0.66,
  0.72,
  0.77,
  0.82,
  0.86,
  0.9,
  0.94,
] as const;

export const CENTERLINE_SAMPLES = 96;
export const SAGITTAL_BAND_SHARE = 0.35;
export const LEVEL_CHORD = [0.1, 0.9] as const;

export const BODY_POSITION_STEP_M = 0.001;
export const ANATOMY_POSITION_STEP_M = 0.002;
export const COORD_ONE = 65535;
export const WEIGHT_ONE = 255;
