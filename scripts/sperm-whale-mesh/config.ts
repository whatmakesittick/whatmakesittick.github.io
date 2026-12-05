export const SOURCE_FILE = '../planning/sperm-whale-assets/sperm_whale_interior.glb';
export const OUTPUT_FILE = 'explainers/sperm-whale/src/scene/parts/whale/whaleMesh.data.ts';
export const DATA_TYPE_IMPORT = './meshData';

export const SOURCE_UNITS_PER_METRE = 100;
export const TARGET_LENGTH_M = 12;
export const TARGET_VOLUME_M3 = 14.6;
export const TARGET_EYE_SHARE = 0.215;
export const TARGET_HEAD_SHARE = 0.274;
export const EYE_MESH = 'eyes';
export const CONDYLE_MESH = 'cranium';

export const SKIN_MESH = 'body01Shape';

export interface MeshEntry {
  readonly id: string;
  readonly source: string;
  readonly ship: boolean;
}

export const MESHES: readonly MeshEntry[] = [
  { id: 'skin', source: SKIN_MESH, ship: true },
  { id: 'eyes', source: 'eyesShape1', ship: true },
  { id: 'cranium', source: 'cranium01Shape', ship: false },
  { id: 'jaw', source: 'lower_jaw01Shape', ship: false },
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

export const POSITION_STEP_M = 0.001;
export const COORD_ONE = 65535;
export const WEIGHT_ONE = 255;
