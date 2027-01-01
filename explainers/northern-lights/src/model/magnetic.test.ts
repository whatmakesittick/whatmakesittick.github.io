import { describe, expect, it } from 'vitest';
import type { CityId, Site } from '../ids';
import { dipoleOf, magneticOf, placeAt, siteOfDipole, twinOf } from './magnetic';
import { CITIES, FLARE, POLE } from './scale';

const WEST: readonly CityId[] = [
  'churchill',
  'tromso',
  'reykjavik',
  'edinburgh',
  'berlin',
  'kyiv',
  'newYork',
];

function expectSame(one: Site, other: Site): void {
  const across = Math.cos((one.latitude * Math.PI) / 180);
  const turn = ((one.longitude - other.longitude + 540) % 360) - 180;
  expect(one.latitude).toBeCloseTo(other.latitude, 2);
  expect(turn * across).toBeCloseTo(0, 2);
}

describe('magnetic latitude', () => {
  it('has its pole in the far north of Canada', () => {
    expect(dipoleOf(POLE).latitude).toBeCloseTo(90);
    expect(dipoleOf({ latitude: POLE.latitude - 20, longitude: POLE.longitude })).toEqual({
      latitude: expect.closeTo(70, 6) as number,
      turnDeg: expect.closeTo(0, 6) as number,
    });
  });

  it('fits the cities of the page', () => {
    WEST.forEach((city) =>
      expect(Math.abs(magneticOf(CITIES[city]).latitude - CITIES[city].magnetic)).toBeLessThan(0.8),
    );
    expect(Math.abs(magneticOf(CITIES.tokyo).latitude - CITIES.tokyo.magnetic)).toBeLessThan(2.5);
  });

  it('finds the way back to the map', () => {
    [...Object.values(CITIES), FLARE].forEach((site) => {
      expectSame(siteOfDipole(dipoleOf(site)), site);
      expectSame(placeAt(magneticOf(site)), site);
    });
  });

  it('puts the twin on the other side of the Earth', () => {
    const twin = twinOf({ latitude: 66, turnDeg: 0 });
    expect(twin.latitude).toBeLessThan(-50);
    expect(dipoleOf(twin).latitude).toBeCloseTo(-66);
  });
});
