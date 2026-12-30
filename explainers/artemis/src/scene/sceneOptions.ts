import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { SceneOptions } from '@core/scene/shell';
import { SPACE } from '../theme';

const CAMERA = {
  fov: 34,
  near: 0.3,
  far: 8000,
  maxPolarAngle: Math.PI,
  floorMargin: 0,
} as const;

export const SCENE_OPTIONS: SceneOptions = {
  background: SPACE.room,
  stage: false,
  gaugeSide: 'right',
  camera: CAMERA,
  highlight: { undimmed: [UNDIMMED_GROUP] },
};
