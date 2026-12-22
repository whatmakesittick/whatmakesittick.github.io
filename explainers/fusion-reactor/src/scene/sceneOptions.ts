import type { Intersection } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { hitMaterial } from '@core/scene/occlusion';
import type { SceneOptions } from '@core/scene/shell';
import type { PartId } from '../ids';
import { MAX_POLAR_ANGLE } from './cameraViews';
import { HALL_LOOK } from './parts/hall';

const CAMERA = {
  fov: 45,
  near: 0.02,
  far: 80,
  minDistance: 0.5,
  maxDistance: 30,
  floorMargin: 0.1,
} as const;

const UNDIMMED_PARTS: readonly PartId[] = [
  'solenoid',
  'ringCoils',
  'plasma',
  'legs',
  'fieldLine',
  'ion',
  'electron',
  'helium',
  'neutron',
];

export const HALL_GROUP = 'hall';

export function blocksLabels(hit: Intersection): boolean {
  const material = hitMaterial(hit);
  return material === undefined || !material.transparent || material.depthWrite;
}

export const SCENE_OPTIONS: SceneOptions = {
  background: HALL_LOOK.background,
  stage: false,
  occlusionHitFilter: blocksLabels,
  camera: {
    fov: CAMERA.fov,
    near: CAMERA.near,
    far: CAMERA.far,
    maxPolarAngle: MAX_POLAR_ANGLE,
    distance: { min: CAMERA.minDistance, max: CAMERA.maxDistance },
    floorMargin: CAMERA.floorMargin,
  },
  gaugeSide: 'right',
  highlight: { undimmed: [UNDIMMED_GROUP, HALL_GROUP, ...UNDIMMED_PARTS] },
};
