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
import { FREE_SWING, clampViewCamera, samePoint, shaftBox, shaftSwing } from './clamp';

const DISTANCE = 1.5;
const BELOW: Point = [-3, -20, -10];
const PIT_TARGET: Point = [0, 7, DISTANCE];
const SWING_MAX = Math.PI / 9;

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
    const atRim: Point = [SHAFT.halfWidth + 1, SHAFT_GROUND_Y - 1, DISTANCE + 5];
    expect(clampViewCamera('shaftTop', atRim, DISTANCE)[1]).toBe(
      SHAFT_GROUND_Y + SHAFT_FLOOR_MARGIN,
    );
  });

  it('builds the shaft box at the current portal plane', () => {
    expect(shaftBox(-4)).toEqual({
      minX: -SHAFT.halfWidth,
      maxX: SHAFT.halfWidth,
      floorY: SHAFT.floorY,
      groundY: SHAFT_GROUND_Y,
      nearZ: -4,
    });
  });

  it('keeps a low shaft camera behind the far wall inside the walls of the stretched pit', () => {
    const inside: Point = [SHAFT.halfWidth - 2, -6, DISTANCE + SHAFT.length + 20];
    expect(clampViewCamera('shaftLow', inside, DISTANCE)).toEqual(inside);
    const wide: Point = [SHAFT.halfWidth + 5, -6, DISTANCE + SHAFT.length + 20];
    const [x, y] = clampViewCamera('shaftLow', wide, DISTANCE);
    expect(x).toBeLessThan(SHAFT.halfWidth);
    expect(x).toBeGreaterThan(SHAFT.halfWidth - 1);
    expect(y).toBe(-6);
  });

  it('lets a low shaft camera swing only a little to the side while it is below the rim', () => {
    const reach = 56;
    const swing = shaftSwing([5, -6, DISTANCE + reach], PIT_TARGET);
    expect(swing.max).toBeLessThanOrEqual(SWING_MAX);
    expect(swing.min).toBeGreaterThanOrEqual(-SWING_MAX);
    expect(reach * Math.sin(swing.max)).toBeLessThan(SHAFT.halfWidth);
    expect(reach * Math.sin(-swing.min)).toBeLessThan(SHAFT.halfWidth);
    expect(shaftSwing([0, -6, DISTANCE + 5], PIT_TARGET)).toEqual({
      min: -SWING_MAX,
      max: SWING_MAX,
    });
    expect(shaftSwing([5, SHAFT_GROUND_Y + 1, DISTANCE + reach], PIT_TARGET)).toBe(FREE_SWING);
  });

  it('never swings a low shaft camera back from where it already is', () => {
    const wide: Point = [30, -6, DISTANCE + 30];
    expect(shaftSwing(wide, PIT_TARGET).max).toBeCloseTo(Math.PI / 4, 9);
  });

  it('leaves a free camera where it is', () => {
    const free: Point = [20, 5, 30];
    expect(samePoint(clampViewCamera('sectionSide', free, DISTANCE), free)).toBe(true);
  });
});
