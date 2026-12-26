import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { SceneOptions } from '@core/scene/shell';
import { AIR } from '../theme';

const CAMERA = {
  fov: 34,
  near: 0.05,
  far: 3200,
  maxPolarAngle: Math.PI,
  floorMargin: 0,
} as const;

export const SCENE_OPTIONS: SceneOptions = {
  background: AIR.room,
  stage: false,
  gaugeSide: 'top',
  camera: CAMERA,
  highlight: { undimmed: [UNDIMMED_GROUP] },
};
