import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { SceneOptions } from '@core/scene/shell';
import type { PartId } from '../ids';
import { MAX_POLAR_ANGLE } from '../model/scale';
import { THEME } from '../theme';

const CAMERA = {
  near: 1,
  far: 120000,
  fov: 32,
  minDistance: 12,
  maxDistance: 6000,
  floorMargin: 2,
} as const;

export const FOG = { near: 1500, far: 90000 } as const;

const HIGHLIGHT_DIM = { saturation: 0.35, brightness: 0.5, emissive: 0.3 } as const;

const UNDIMMED_PARTS: readonly PartId[] = ['site', 'launchMount', 'plume'];

export const SCENE_OPTIONS: SceneOptions = {
  background: THEME.haze,
  fog: { color: THEME.haze, near: FOG.near, far: FOG.far },
  stage: false,
  camera: {
    near: CAMERA.near,
    far: CAMERA.far,
    fov: CAMERA.fov,
    maxPolarAngle: MAX_POLAR_ANGLE,
    distance: { min: CAMERA.minDistance, max: CAMERA.maxDistance },
    floorMargin: CAMERA.floorMargin,
  },
  gaugeSide: 'right',
  highlight: { dim: HIGHLIGHT_DIM, undimmed: [UNDIMMED_GROUP, ...UNDIMMED_PARTS] },
};
