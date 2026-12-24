import type { SceneOptions } from '@core/scene/shell';
import { blocksLabels } from './parts/cut';

const SPACE_BLACK = '#000000';
const CAMERA = {
  fov: 40,
  near: 0.1,
  far: 2000,
  maxPolarAngle: Math.PI,
  distance: { min: 0.8, max: 420 },
} as const;

export const SCENE_OPTIONS: SceneOptions = {
  background: SPACE_BLACK,
  stage: false,
  occlusionHitFilter: blocksLabels,
  camera: CAMERA,
  gaugeSide: 'right',
};
