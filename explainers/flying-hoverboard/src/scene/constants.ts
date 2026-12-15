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
  fogNear: 250,
  fogFar: 1600,
} as const;

export const HIGHLIGHT_DIM = { saturation: 0.4, brightness: 0.55, emissive: 0.25 } as const;

export const UNDIMMED_PARTS: readonly PartId[] = ['gorge', 'takeOffPad', 'landingPlatform', 'wake'];
