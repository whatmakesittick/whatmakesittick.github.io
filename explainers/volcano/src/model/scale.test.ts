import { describe, expect, it } from 'vitest';
import { ORIGIN, elevationOf, heightOfElevation, placeOf, toMetres, toUnits } from './scale';

describe('scale', () => {
  it('counts a hundred metres to the unit, from the level of the vents', () => {
    expect(toUnits(395)).toBeCloseTo(3.95, 9);
    expect(toMetres(3.95)).toBeCloseTo(395, 9);
    expect(heightOfElevation(ORIGIN.elevationM)).toBe(0);
    expect(elevationOf(heightOfElevation(517))).toBeCloseTo(517, 9);
  });

  it('puts the south vent at the origin, east to the right and north away', () => {
    expect(placeOf(ORIGIN.latitude, ORIGIN.longitude, 1100).map(Math.abs)).toEqual([0, 0, 0]);
    const [east, , south] = placeOf(ORIGIN.latitude + 0.01, ORIGIN.longitude + 0.01, 1100);
    expect(east).toBeCloseTo(10.5, 1);
    expect(south).toBeCloseTo(-11.07, 2);
  });
});
