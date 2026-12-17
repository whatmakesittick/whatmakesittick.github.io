import { describe, expect, it } from 'vitest';
import type { Point } from '../ids';
import {
  CAMERA_FLOOR,
  FACE_OPEN_MIN_Z,
  OPEN_HALF_MIN_X,
  SHAFT,
  SHAFT_FLOOR_MARGIN,
  SHAFT_GROUND_Y,
} from '../model';
import { clampViewCamera, samePoint, shaftBox } from './clamp';

const DISTANCE = 1.5;
const BELOW: Point = [-3, -20, -10];

describe('tunnel boring machine camera clamp', () => {
  it('keeps a machine camera in the open half above the cut floor', () => {
    expect(clampViewCamera('jacksClose', BELOW, DISTANCE)).toEqual([
      OPEN_HALF_MIN_X,
      CAMERA_FLOOR.machine,
      -10,
    ]);
  });

  it('lets the face view drop to the lower floor in front of the face', () => {
    const ahead: Point = [-3, -20, FACE_OPEN_MIN_Z + 1];
    expect(clampViewCamera('faceFront', ahead, DISTANCE)).toEqual([
      -3,
      CAMERA_FLOOR.face,
      FACE_OPEN_MIN_Z + 1,
    ]);
    expect(clampViewCamera('faceFront', BELOW, DISTANCE)).toEqual([
      OPEN_HALF_MIN_X,
      CAMERA_FLOOR.machine,
      -10,
    ]);
  });

  it('keeps a shaft camera above the shaft floor and past the portal plane', () => {
    const floor = SHAFT.floorY + SHAFT_FLOOR_MARGIN;
    expect(clampViewCamera('shaftLow', BELOW, DISTANCE)).toEqual([
      -3,
      floor,
      DISTANCE + SHAFT_FLOOR_MARGIN,
    ]);
    const outside: Point = [SHAFT.halfWidth + 1, 0, DISTANCE + 5];
    expect(clampViewCamera('shaftTop', outside, DISTANCE)[1]).toBe(
      SHAFT_GROUND_Y + SHAFT_FLOOR_MARGIN,
    );
  });

  it('builds the shaft box at the current portal plane', () => {
    expect(shaftBox(-4, 0)).toEqual({
      minX: -SHAFT.halfWidth,
      maxX: SHAFT.halfWidth,
      floorY: SHAFT.floorY,
      groundY: SHAFT_GROUND_Y,
      nearZ: -4,
    });
  });

  it('lets a shaft camera behind the hidden far wall swing wide without a lift', () => {
    const wide: Point = [SHAFT.halfWidth + 5, -6, DISTANCE + SHAFT.length + 20];
    expect(clampViewCamera('shaftLow', wide, DISTANCE)).toEqual(wide);
  });

  it('leaves a free camera where it is', () => {
    const free: Point = [20, 5, 30];
    expect(samePoint(clampViewCamera('sectionSide', free, DISTANCE), free)).toBe(true);
  });
});
