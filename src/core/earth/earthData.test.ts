import { describe, expect, it } from 'vitest';
import { earthData } from './earth.data';
import { readCities, readCoast } from './earthData';

describe('earth data', () => {
  it('holds closed coastlines on the globe', () => {
    const rings = readCoast(earthData.coast);
    expect(rings).toHaveLength(230);
    rings.flat().forEach(([lonE, latN]) => {
      expect(Math.abs(lonE)).toBeLessThanOrEqual(180.1);
      expect(Math.abs(latN)).toBeLessThanOrEqual(90.1);
    });
  });

  it('knows London', () => {
    const cities = readCities(earthData.cities);
    expect(cities).toHaveLength(2500);
    const london = cities.filter(
      ({ at: [lonE, latN] }) => Math.hypot(lonE + 0.1, latN - 51.5) < 0.2,
    );
    expect(london.some(({ size }) => size > 0.7)).toBe(true);
  });

  it('reads nothing from nothing', () => {
    expect(readCoast('')).toEqual([]);
    expect(readCities('')).toEqual([]);
  });
});
