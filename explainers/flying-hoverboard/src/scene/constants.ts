import { toRadians } from '@core/math';
import type { PartId } from '../ids';

export const SCENE_LIMITS = {
  cameraFov: 32,
  cameraNear: 0.1,
  cameraFar: 3200,
  cameraMinDistance: 2,
  cameraMaxDistance: 400,
  maxPolarAngle: toRadians(150),
  floorMargin: 0.5,
  fogNear: 90,
  fogFar: 1400,
} as const;

export const HIGHLIGHT_DIM = { saturation: 0.8, brightness: 0.8, emissive: 0.7 } as const;

export const UNDIMMED_PARTS: readonly PartId[] = ['gorge', 'takeOffPad', 'landingPlatform', 'wake'];
