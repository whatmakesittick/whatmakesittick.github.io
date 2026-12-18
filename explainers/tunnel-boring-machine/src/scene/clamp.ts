import { MathUtils } from 'three';
import type { CameraView, Point } from '../ids';
import {
  CUT_BY_VIEW,
  SHAFT,
  SHAFT_GROUND_Y,
  clampMachineCamera,
  clampShaftCamera,
  isShaftView,
} from '../model';
import type { ShaftBox } from '../model';

export interface Swing {
  readonly min: number;
  readonly max: number;
}

export const FREE_SWING: Swing = { min: -Infinity, max: Infinity };

const SWING_MAX = MathUtils.degToRad(20);
const SWING_WALL_M = 1;

export function farWallZ(distance: number): number {
  return distance + SHAFT.length;
}

export function shaftBox(distance: number): ShaftBox {
  return {
    minX: -SHAFT.halfWidth,
    maxX: SHAFT.halfWidth,
    floorY: SHAFT.floorY,
    groundY: SHAFT_GROUND_Y,
    nearZ: distance,
  };
}

export function clampViewCamera(view: CameraView, point: Point, distance: number): Point {
  return isShaftView(view)
    ? clampShaftCamera(shaftBox(distance), point)
    : clampMachineCamera(CUT_BY_VIEW[view], point);
}

export function samePoint(a: Point, b: Point): boolean {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

function swingTo(side: number, reach: number): number {
  return Math.asin(MathUtils.clamp(side / reach, 0, 1));
}

export function shaftSwing(camera: Point, target: Point): Swing {
  const [x, y, z] = camera;
  if (y >= SHAFT_GROUND_Y) return FREE_SWING;
  const dx = x - target[0];
  const dz = z - target[2];
  const reach = Math.hypot(dx, dz);
  const room = SHAFT.halfWidth - SWING_WALL_M;
  const right = Math.min(SWING_MAX, swingTo(room - target[0], reach));
  const left = Math.min(SWING_MAX, swingTo(room + target[0], reach));
  const azimuth = Math.atan2(dx, dz);
  return { min: Math.min(-left, azimuth), max: Math.max(right, azimuth) };
}
