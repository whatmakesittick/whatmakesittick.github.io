import { Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { REGION_IDS } from '../ids';
import type { PoseReading } from '../ids';
import { FLIGHT } from '../model/clock';
import { pieceAt } from '../model/pieces';
import { poseAt } from '../model/place';
import { applyPiece, applyPose, axisPoint, regionBox, viewDirection } from './pose';

const UPRIGHT: PoseReading = { nose: [0, 1, 0], focus: 49, lift: 0 };

function placed(object: Object3D, point: Vector3): number[] {
  object.updateMatrixWorld();
  return object.localToWorld(point).toArray();
}

function expectClose(actual: readonly number[], wanted: readonly number[]): void {
  actual.forEach((value, index) => expect(value).toBeCloseTo(wanted[index], 6));
}

describe('pose', () => {
  it('measures along the nose from the focus', () => {
    expect(axisPoint(UPRIGHT, 49)).toEqual([0, 0, 0]);
    expectClose(axisPoint(UPRIGHT, 0, 6.4, 2), [6.4, -49, 2]);
  });

  it('puts an object where the axis points say, in any attitude', () => {
    [0, 25, 50, 58, 72, 88, 100].forEach((unit) => {
      const pose = poseAt(unit, FLIGHT);
      const object = new Object3D();
      applyPose(object, pose);
      expectClose(placed(object, new Vector3(3, 80, -2)), axisPoint(pose, 80, 3, -2));
    });
  });

  it('puts a piece on its pivot and hides it when it is gone', () => {
    const object = new Object3D();
    const on = pieceAt('boosterEast', 20, FLIGHT);
    applyPiece(object, on);
    expect(object.visible).toBe(true);
    expectClose(placed(object, new Vector3()), axisPoint(poseAt(20, FLIGHT), 25, 6.4));
    applyPiece(object, pieceAt('boosterEast', 60, FLIGHT));
    expect(object.visible).toBe(false);
  });

  it('gives every view a box with a size and a unit direction', () => {
    REGION_IDS.forEach((id) => {
      const pose = poseAt(40, FLIGHT);
      const size = regionBox(id, pose).getSize(new Vector3());
      expect(Math.min(...size.toArray())).toBeGreaterThan(0);
      (['wide', 'tall'] as const).forEach((shape) =>
        expect(Math.hypot(...viewDirection(id, shape, pose))).toBeCloseTo(1, 9),
      );
    });
  });

  it('moves the box of a part with the rocket and the box of the pad with the ground', () => {
    const engines = regionBox('engines', UPRIGHT).getCenter(new Vector3());
    expectClose(engines.toArray(), [0, -47, 0]);
    const [still, lifted] = [0, 10].map((lift) => regionBox('pad', { ...UPRIGHT, lift }));
    expect(still.min.y - lifted.min.y).toBe(10);
  });

  it('looks up at the engines from below in the frame of the rocket', () => {
    expect(viewDirection('engines', 'wide', UPRIGHT)[1]).toBeLessThan(-0.5);
    const level = viewDirection('engines', 'wide', { ...UPRIGHT, nose: [1, 0, 0] });
    expect(level[0]).toBeLessThan(-0.5);
  });
});
