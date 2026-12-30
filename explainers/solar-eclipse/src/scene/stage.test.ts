import { Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  MOON_DISTANCE_SHRINK,
  OPENING,
  PLACES,
  assemblyStateOf,
  axesOf,
  fixedPoint,
  groundPoint,
  shadowAt,
} from '../model';
import { azel, moonOnStage, turnEarth, turnMoon, vectorOf } from './stage';

const AXES = axesOf(shadowAt('aug2', 31_648));

function expectSame(found: Vector3, wanted: Vector3): void {
  expect(found.distanceTo(wanted)).toBeLessThan(1e-9);
}

describe('turnEarth', () => {
  it('brings every place to where the model has it', () => {
    const globe = new Object3D();
    turnEarth(globe, AXES);
    [PLACES.tarifa, PLACES.kyiv, PLACES.mecca].forEach((place) =>
      expectSame(
        vectorOf(fixedPoint(place)).applyQuaternion(globe.quaternion),
        vectorOf(groundPoint(AXES, place)),
      ),
    );
  });
});

describe('turnMoon', () => {
  it('shows the near side to the Earth, north up and east on the right of the Earth', () => {
    const globe = new Object3D();
    const at = [0.4, 0.3, 5.6] as const;
    turnMoon(globe, at, AXES);
    const seen = (x: number, y: number, z: number) =>
      new Vector3(x, y, z).applyQuaternion(globe.quaternion);
    expectSame(seen(1, 0, 0), vectorOf(at).negate().normalize());
    expect(seen(0, 1, 0).dot(vectorOf(AXES.pole))).toBeGreaterThan(0.9);
    expect(seen(0, 0, -1).x).toBeLessThan(-0.9);
  });
});

describe('moonOnStage', () => {
  it('keeps the Moon in line and draws it ten times nearer until asked', () => {
    const { space } = assemblyStateOf(OPENING, 26);
    if (!space) throw new Error('the opening is in space');
    const [near, far] = [moonOnStage(space, 0), moonOnStage(space, 1)];
    expect(near.slice(0, 2)).toEqual([space.moon.x, space.moon.y]);
    expect(near.slice(0, 2)).toEqual(far.slice(0, 2));
    expect(far[2] / near[2]).toBeCloseTo(MOON_DISTANCE_SHRINK, 6);
    expect(far[2]).toBeCloseTo(space.moon.distance, 6);
  });
});

describe('azel', () => {
  it('has the north ahead, the east on the right and the zenith above', () => {
    expectSame(azel(0, 0), new Vector3(0, 0, -1));
    expectSame(azel(90, 0), new Vector3(1, 0, 0));
    expectSame(azel(12, 90), new Vector3(0, 1, 0));
  });
});
