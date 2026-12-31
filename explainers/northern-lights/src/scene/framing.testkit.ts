import { PerspectiveCamera } from 'three';
import type { Vector3 } from 'three';
import { applyLens, lensSlope } from '@core/scene/lens';
import type { ViewportSize } from '@core/scene/lens';
import type { AssemblyState } from '../ids';
import { FIELD_DEG, areaOf, poseOf } from './framing';

export type OnStage = readonly [acrossPercent: number, downPercent: number];

export function cameraFor(state: AssemblyState, size: ViewportSize): PerspectiveCamera {
  const { position, target, zoom, near, far } = poseOf(state, areaOf(size));
  const camera = new PerspectiveCamera(FIELD_DEG, 1, near, far);
  camera.zoom = zoom;
  applyLens(camera, size, lensSlope(FIELD_DEG));
  camera.position.copy(position);
  camera.lookAt(target);
  camera.updateMatrixWorld(true);
  return camera;
}

export function onStage(
  point: Vector3,
  camera: PerspectiveCamera,
  { width, height, safe }: ViewportSize,
): OnStage {
  const { x, y } = point.clone().project(camera);
  const [right, down] = [((x + 1) / 2) * width, ((1 - y) / 2) * height];
  return [
    (100 * (right - safe.left)) / (width - safe.left - safe.right),
    (100 * (down - safe.top)) / (height - safe.top - safe.bottom),
  ];
}
