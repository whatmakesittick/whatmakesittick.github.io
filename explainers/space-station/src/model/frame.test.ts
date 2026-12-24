import { describe, expect, it } from 'vitest';
import { toScene } from './frame';
import type { ScenePoint, StationPoint } from './frame';
import { MODULES, MODULE_ROW_Z } from './layout';

const FORWARD: StationPoint = [1, 0, 0];
const STARBOARD: StationPoint = [0, 1, 0];
const NADIR: StationPoint = [0, 0, 1];

function cross(a: ScenePoint, b: ScenePoint): number[] {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

describe('station frame in the scene', () => {
  it('keeps the frame right handed', () => {
    const third = cross(toScene(FORWARD), toScene(STARBOARD));
    toScene(NADIR).forEach((value, axis) => expect(third[axis]).toBeCloseTo(value));
  });

  it('points the Earth down and flies toward plus x', () => {
    expect(toScene(NADIR)[1]).toBe(-1);
    expect(toScene(FORWARD)[0]).toBe(1);
  });

  it('puts Kibo to the left of a crew member who looks forward with the head up', () => {
    const [, , kibo] = toScene(MODULES.kibo.to);
    const [, , columbus] = toScene(MODULES.columbus.to);
    expect(kibo).toBeLessThan(0);
    expect(columbus).toBeGreaterThan(0);
  });

  it('hangs the modules on the Earth side with Zvezda last', () => {
    expect(toScene([0, 0, MODULE_ROW_Z])[1]).toBeLessThan(0);
    const ends = Object.values(MODULES).map(({ to }) => toScene(to)[0]);
    expect(Math.min(...ends)).toBe(toScene(MODULES.zvezda.to)[0]);
  });
});
