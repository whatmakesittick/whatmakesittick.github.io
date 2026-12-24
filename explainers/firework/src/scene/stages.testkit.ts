import { PerspectiveCamera } from 'three';
import type { Vector3 } from 'three';
import type { CameraPose } from '@core/scene/frameBox';
import type { Rect } from '@core/scene/labelLayout';
import { applyLens, lensSlope } from '@core/scene/lens';
import type { ViewportSize } from '@core/scene/lens';
import type { Corner } from './burstRoom';
import { SCENE_OPTIONS } from './sceneOptions';

const FOV = SCENE_OPTIONS.camera?.fov ?? Number.NaN;
const REACH = { near: 0.01, far: 8000 } as const;
const EDGE_PX = 16;
const BUTTON_PX = 44;
const GAUGE = { top: 60, bottom: 267 } as const;

export const SLOPE = lensSlope(FOV);

export interface Stage {
  size: ViewportSize;
  card: Corner;
}

type Pair = readonly [across: number, down: number];

export function sizeOf([width, height]: Pair, [right, bottom]: Pair): ViewportSize {
  return { width, height, safe: { top: 0, right, bottom, left: 0 } };
}

function stage(size: Pair, controls: Pair, [right, bottom]: Pair): Stage {
  return { size: sizeOf(size, controls), card: { right, bottom } };
}

export const STAGES: Readonly<Record<string, Stage>> = {
  'a large window': stage([962, 966], [206, 189], [189.1, 212.7]),
  'a laptop': stage([834, 900], [206, 175], [168, 190.4]),
  'a small laptop': stage([741, 720], [206, 215], [168, 190.4]),
  'a small window': stage([637, 700], [206, 219], [168, 190.4]),
  'a desktop': stage([1113, 1080], [206, 185], [216, 239.6]),
  'a very large window': stage([1484, 1300], [206, 145], [216, 239.6]),
  'the expanded stage': stage([1660, 966], [206, 145], [216, 239.6]),
  'a tablet': stage([768, 511], [10, 95], [162, 184.4]),
  'a tablet in landscape': stage([593, 768], [16, 219], [112, 112]),
  'a phone': stage([390, 421], [10, 95], [106, 106]),
  'a small phone': stage([360, 319], [10, 95], [106, 106]),
  'a phone in landscape': stage([421, 390], [10, 95], [106, 106]),
  'an expanded phone': stage([390, 844], [10, 95], [106, 106]),
  'an expanded small phone': stage([360, 640], [10, 95], [106, 106]),
  'the page of a host': stage([734, 411], [0, 0], [168, 230.4]),
  'the narrow page of a host': stage([526, 294], [0, 0], [112, 152]),
};

export const EVERY_STAGE = Object.entries(STAGES);

export function controlsOn({ width, safe }: ViewportSize): readonly Rect[] {
  if (safe.right === 0) return [];
  const edge = Math.min(safe.right, EDGE_PX);
  const right = width - edge;
  const button = { left: right - BUTTON_PX, right, top: edge, bottom: edge + BUTTON_PX };
  return safe.right > EDGE_PX ? [button, { ...GAUGE, left: width - safe.right, right }] : [button];
}

export function cameraAt(size: ViewportSize, { position, target }: CameraPose): PerspectiveCamera {
  const camera = new PerspectiveCamera(FOV, 1, REACH.near, REACH.far);
  applyLens(camera, size, SLOPE);
  camera.position.copy(position);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  return camera;
}

export function toPixels(
  place: Vector3,
  camera: PerspectiveCamera,
  { width, height }: ViewportSize,
): [x: number, y: number] {
  const { x, y } = place.clone().project(camera);
  return [((x + 1) / 2) * width, ((1 - y) / 2) * height];
}
