import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { SceneOptions } from '@core/scene/shell';
import type { PartId } from '../ids';
import { THEME } from '../theme';
import { keepsFixtureHit } from './parts/world/xray';

const CAMERA = {
  near: 0.01,
  far: 80,
  maxPolarAngle: 0.56 * Math.PI,
  minDistance: 0.12,
  maxDistance: 14,
  floorMargin: 0.02,
} as const;

export const FOG = { near: 9, far: 34 } as const;

const HIGHLIGHT_DIM = { saturation: 0.35, brightness: 0.5, emissive: 0.3 } as const;

const UNDIMMED_PARTS: readonly PartId[] = [
  'groundForce',
  'pressurePoint',
  'centreOfMass',
  'lightStrip',
];

export const SCENE_OPTIONS: SceneOptions = {
  background: THEME.hall,
  fog: { color: THEME.hall, near: FOG.near, far: FOG.far },
  stage: false,
  occlusionHitFilter: keepsFixtureHit,
  camera: {
    near: CAMERA.near,
    far: CAMERA.far,
    maxPolarAngle: CAMERA.maxPolarAngle,
    distance: { min: CAMERA.minDistance, max: CAMERA.maxDistance },
    floorMargin: CAMERA.floorMargin,
  },
  gaugeSide: 'right',
  highlight: { dim: HIGHLIGHT_DIM, undimmed: [UNDIMMED_GROUP, ...UNDIMMED_PARTS] },
};
