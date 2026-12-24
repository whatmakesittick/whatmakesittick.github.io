import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { lengthOfLine, lineAlong, lineBetween, movedLine, pointOnLine } from './softLine';

const at = (x: number, y: number, z: number, tilt = 0): Matrix4 =>
  new Matrix4().makeRotationX(tilt).setPosition(x, y, z);

describe('lineBetween', () => {
  const root = at(0, 0, 0);
  const end = at(0.5, 0.2, 0.3, 0.6);

  it('starts and ends at its fittings', () => {
    const line = lineBetween(root, end, 1.2);
    expect(pointOnLine(line, 0).distanceTo(new Vector3())).toBeLessThan(1e-9);
    expect(pointOnLine(line, 1).distanceTo(new Vector3(0.5, 0.2, 0.3))).toBeLessThan(1e-9);
  });

  it('keeps its length whatever the distance', () => {
    [0.3, 0.5, 0.8].forEach((x) =>
      expect(lengthOfLine(lineBetween(root, at(x, 0.2, 0.1, 0.4), 1.2))).toBeCloseTo(1.2, 1),
    );
  });
});

describe('lineAlong', () => {
  it('is straight for a straight chain', () => {
    const chain = [0, 1, 2].map((y) => new Vector3(0, y, 0));
    const middle = pointOnLine(lineAlong(chain), 0.5);
    expect(middle.distanceTo(new Vector3(0, 1, 0))).toBeLessThan(1e-6);
  });
});

describe('movedLine', () => {
  it('moves every point with the frame', () => {
    const line = lineBetween(at(0, 0, 0), at(0.4, 0.1, 0, 0.5), 0.9);
    const frame = at(1, 2, 3, 0.7);
    const moved = pointOnLine(movedLine(line, frame), 0.4);
    expect(moved.distanceTo(pointOnLine(line, 0.4).applyMatrix4(frame))).toBeLessThan(1e-9);
  });
});
