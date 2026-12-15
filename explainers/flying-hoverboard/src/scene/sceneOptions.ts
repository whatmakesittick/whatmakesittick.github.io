import type { SceneOptions } from '@core/scene/shell';
import { THEME } from '../theme';
import { SCENE_LIMITS, UNDIMMED_PARTS } from './constants';

export const SCENE_OPTIONS: SceneOptions = {
  background: THEME.skyHorizon,
  fog: { color: THEME.skyHorizon, near: SCENE_LIMITS.fogNear, far: SCENE_LIMITS.fogFar },
  stage: false,
  camera: {
    near: SCENE_LIMITS.cameraNear,
    far: SCENE_LIMITS.cameraFar,
    maxPolarAngle: SCENE_LIMITS.maxPolarAngle,
    distance: { min: SCENE_LIMITS.cameraMinDistance, max: SCENE_LIMITS.cameraMaxDistance },
    floorMargin: SCENE_LIMITS.floorMargin,
  },
  gaugeSide: 'right',
  highlight: { undimmed: UNDIMMED_PARTS },
};
