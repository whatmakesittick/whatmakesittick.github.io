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
