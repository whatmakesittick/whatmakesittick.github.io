import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { SceneOptions } from '@core/scene/shell';
import type { PartId } from '../ids';
import { THEME } from '../theme';

const CAMERA = {
  near: 0.25,
  far: 18000,
  fov: 32,
  maxPolarAngle: 1.75,
  minDistance: 2.5,
  maxDistance: 1500,
  floorMargin: 0.4,
} as const;

export const FOG = { near: 900, far: 11000 } as const;

const HIGHLIGHT_DIM = { saturation: 0.35, brightness: 0.5, emissive: 0.3 } as const;

const UNDIMMED_PARTS: readonly PartId[] = ['liftArrows'];

export const SCENE_OPTIONS: SceneOptions = {
  background: THEME.haze,
  fog: { color: THEME.haze, near: FOG.near, far: FOG.far },
  stage: false,
  camera: {
    near: CAMERA.near,
    far: CAMERA.far,
    fov: CAMERA.fov,
    maxPolarAngle: CAMERA.maxPolarAngle,
    distance: { min: CAMERA.minDistance, max: CAMERA.maxDistance },
    floorMargin: CAMERA.floorMargin,
  },
  gaugeSide: 'right',
  highlight: { dim: HIGHLIGHT_DIM, undimmed: [UNDIMMED_GROUP, ...UNDIMMED_PARTS] },
};
