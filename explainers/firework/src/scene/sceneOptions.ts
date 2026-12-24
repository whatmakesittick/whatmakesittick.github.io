import type { Intersection } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { hitMaterial } from '@core/scene/occlusion';
import type { SceneOptions } from '@core/scene/shell';
import type { PartId } from '../ids';
import { NIGHT } from '../theme';
import { MAX_POLAR_ANGLE } from './cameraViews';

const CAMERA = { fov: 45, near: 0.1, far: 7000, floorMargin: 0.5 } as const;

const UNDIMMED_PARTS: readonly PartId[] = [
  'stars',
  'innerStars',
  'trail',
  'ember',
  'gas',
  'burnFront',
];

export function blocksLabels(hit: Intersection): boolean {
  const material = hitMaterial(hit);
  return material === undefined || !material.transparent || material.depthWrite;
}

export const SCENE_OPTIONS: SceneOptions = {
  background: NIGHT.room,
  stage: false,
  gaugeSide: 'right',
  occlusionHitFilter: blocksLabels,
  camera: { ...CAMERA, maxPolarAngle: MAX_POLAR_ANGLE },
  highlight: { undimmed: [UNDIMMED_GROUP, ...UNDIMMED_PARTS] },
};
