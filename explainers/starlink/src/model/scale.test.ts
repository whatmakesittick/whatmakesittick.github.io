import { describe, expect, it } from 'vitest';
import type { Point } from '../ids';
import { BOAT_AT, PLACES } from './layout';
import {
  EARTH_RADIUS,
  GEO_HEIGHT_KM,
  ORBIT_HEIGHT,
  ORBIT_HEIGHT_KM,
  directionOf,
  dot,
  elevationDeg,
  geographic,
  glassMs,
  groundKm,
  hopKm,
  lightMs,
  slantKm,
  toUnits,
  worldPoint,
} from './scale';

const OCEAN = BOAT_AT.ocean;
const { station, london, newYork } = PLACES;

function expectPoint(point: Point, expected: Point): void {
  expected.forEach((value, axis) => expect(point[axis]).toBeCloseTo(value, 2));
}

describe('scale', () => {
  it('draws the earth and the orbits in units of 100 km', () => {
    expect(EARTH_RADIUS).toBeCloseTo(63.71);
    expect(ORBIT_HEIGHT).toBeCloseTo(4.8);
    expect(toUnits(GEO_HEIGHT_KM)).toBeCloseTo(357.86);
  });

  it('counts directions from the middle of the earth', () => {
    expectPoint(geographic(0, 0), [1, 0, 0]);
    expectPoint(geographic(0, 90), [0, 1, 0]);
    expectPoint(geographic(90, 0), [0, 0, 1]);
  });

  it('puts the boat at the origin with east to the right and north away from the reader', () => {
    expectPoint(worldPoint(directionOf(OCEAN), 0, OCEAN), [0, 0, 0]);
    expectPoint(worldPoint(directionOf(OCEAN), ORBIT_HEIGHT_KM, OCEAN), [0, ORBIT_HEIGHT, 0]);
    const east = worldPoint(geographic(OCEAN.latN, OCEAN.lonE + 1), 0, OCEAN);
    const north = worldPoint(geographic(OCEAN.latN + 1, OCEAN.lonE), 0, OCEAN);
    expect(east[0]).toBeGreaterThan(0);
    expect(north[2]).toBeLessThan(0);
  });

  it('puts the places where the spec has them', () => {
    expectPoint(worldPoint(directionOf(station), 0, OCEAN), [17.59, -4.48, -15.52]);
    expectPoint(worldPoint(directionOf(london), 0, OCEAN), [22.67, -6.73, -17.29]);
    expectPoint(worldPoint(directionOf(newYork), 0, OCEAN), [-30.4, -8.25, -7.71]);
    expectPoint(worldPoint(directionOf(station), 0, BOAT_AT.near), [4.42, -0.19, -2.02]);
    expectPoint(worldPoint(directionOf(london), 0, BOAT_AT.near), [10.18, -0.88, -2.7]);
  });

  it('measures the ways on the ground', () => {
    expect(groundKm(directionOf(OCEAN), directionOf(station))).toBeCloseTo(2402, 0);
    expect(groundKm(directionOf(BOAT_AT.near), directionOf(station))).toBeCloseTo(487, 0);
    expect(groundKm(directionOf(station), directionOf(london))).toBeCloseTo(584, 0);
    expect(groundKm(directionOf(newYork), directionOf(london))).toBeCloseTo(5570, 0);
    expect(groundKm(directionOf(OCEAN), directionOf(OCEAN))).toBeCloseTo(0, 0);
  });

  it('sees a satellite overhead at 480 km and one on the horizon much farther away', () => {
    const below = directionOf(OCEAN);
    expect(slantKm(below, below)).toBeCloseTo(ORBIT_HEIGHT_KM);
    expect(elevationDeg(below, below)).toBeCloseTo(90);
    const low = geographic(OCEAN.latN - 7.5618, OCEAN.lonE);
    expect(elevationDeg(low, below)).toBeCloseTo(25, 2);
    expect(slantKm(low, below)).toBeCloseTo(995, 0);
  });

  it('measures a hop straight through space', () => {
    const a = geographic(0, 0);
    const b = geographic(0, 60);
    expect(dot(a, b)).toBeCloseTo(0.5);
    expect(hopKm(a, b)).toBeCloseTo(6851);
  });

  it('gives light 47% more speed in space than in glass', () => {
    expect(lightMs(1000)).toBeCloseTo(3.3, 1);
    expect(glassMs(1000)).toBeCloseTo(4.9, 1);
    expect(glassMs(1000) / lightMs(1000)).toBeCloseTo(1.468);
  });
});
