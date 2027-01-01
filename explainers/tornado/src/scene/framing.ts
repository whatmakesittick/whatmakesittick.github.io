import { lerp } from '@core/math';
import type { ViewportSize } from '@core/scene/lens';
import type { CameraView, Point, Pose } from '../ids';
import { minus } from '../model/pose';

const SMALL_AREA_PX = 400;
const THERE = 1e-4;
const FOLLOW_PER_S = 7;

export const GLIDE_S = { near: 1.4, far: 2.6, back: 0.9 } as const;

const FAR_VIEWS: ReadonlySet<CameraView> = new Set(['whole', 'radar']);

export function glideSeconds(from: CameraView, to: CameraView): number {
  if (from === to) return GLIDE_S.back;
  return FAR_VIEWS.has(from) || FAR_VIEWS.has(to) ? GLIDE_S.far : GLIDE_S.near;
}

export function isSmall({ width, height, safe }: ViewportSize): boolean {
  const across = width - safe.left - safe.right;
  const down = height - safe.top - safe.bottom;
  return Math.min(across, down) <= SMALL_AREA_PX;
}

export function distanceOf({ position, target }: Pose): number {
  return Math.hypot(...minus(position, target));
}

export function plus([x, y, z]: Point, [east, up, south]: Point): Point {
  return [x + east, y + up, z + south];
}

function between(from: Point, to: Point, share: number): Point {
  return [lerp(from[0], to[0], share), lerp(from[1], to[1], share), lerp(from[2], to[2], share)];
}

function isThere(pose: Pose, goal: Pose): boolean {
  const away = Math.max(
    Math.hypot(...minus(pose.position, goal.position)),
    Math.hypot(...minus(pose.target, goal.target)),
  );
  return away < THERE * distanceOf(goal) && Math.abs(pose.zoom - goal.zoom) < THERE;
}

export function closerTo(goal: Pose, pose: Pose, deltaSeconds: number): Pose {
  if (isThere(pose, goal)) return goal;
  const share = 1 - Math.exp(-FOLLOW_PER_S * deltaSeconds);
  return {
    position: between(pose.position, goal.position, share),
    target: between(pose.target, goal.target, share),
    zoom: lerp(pose.zoom, goal.zoom, share),
  };
}
