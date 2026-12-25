import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { SceneOptions } from '@core/scene/shell';
import { SEA } from '../theme';

export const SCENE_OPTIONS: SceneOptions = {
  background: SEA.room,
  stage: false,
  gaugeSide: 'top',
  camera: { fov: 34, near: 0.1, far: 600, maxPolarAngle: Math.PI / 2 },
  highlight: { dim: { saturation: 0.35, brightness: 0.42 }, undimmed: [UNDIMMED_GROUP] },
};
