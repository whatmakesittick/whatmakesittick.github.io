import type { SceneOptions } from '@core/scene/shell';
import { THEME } from '../theme';

const WHALE_DIM = { saturation: 0.75, brightness: 0.8, emissive: 0.25 } as const;

export const SEA_LIMITS = {
  cameraFov: 40,
  cameraNear: 0.3,
  cameraFar: 4000,
  fogNear: 6,
  fogFar: 120,
  minDistanceM: 3,
  maxDistanceM: 150,
  maxPolarAngle: Math.PI - 0.08,
} as const;

export const SCENE_OPTIONS: SceneOptions = {
  background: THEME.seaMidnight,
  fog: { color: THEME.seaShallow, near: SEA_LIMITS.fogNear, far: SEA_LIMITS.fogFar },
  stage: false,
  camera: {
    fov: SEA_LIMITS.cameraFov,
    near: SEA_LIMITS.cameraNear,
    far: SEA_LIMITS.cameraFar,
    maxPolarAngle: SEA_LIMITS.maxPolarAngle,
    distance: { min: SEA_LIMITS.minDistanceM, max: SEA_LIMITS.maxDistanceM },
  },
  gaugeSide: 'right',
  highlight: { dim: WHALE_DIM, undimmed: [] },
};
