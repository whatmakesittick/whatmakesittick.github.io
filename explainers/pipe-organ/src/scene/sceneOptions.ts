import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { SceneOptions } from '@core/scene/shell';
import { THEME } from '../theme';
import { AIR_GROUP } from './constants';
import { keepsCutHit } from './parts/cut';

const CAMERA = {
  near: 0.02,
  far: 60,
  maxPolarAngle: Math.PI * 0.52,
  minDistance: 0.3,
  maxDistance: 22,
} as const;

const HIGHLIGHT_DIM = { saturation: 0.35, brightness: 0.48, emissive: 0.25 } as const;

export const SCENE_OPTIONS: SceneOptions = {
  background: THEME.wall,
  stage: false,
  camera: {
    near: CAMERA.near,
    far: CAMERA.far,
    maxPolarAngle: CAMERA.maxPolarAngle,
    distance: { min: CAMERA.minDistance, max: CAMERA.maxDistance },
  },
  highlight: { dim: HIGHLIGHT_DIM, undimmed: [UNDIMMED_GROUP, AIR_GROUP] },
  occlusionHitFilter: keepsCutHit,
};
