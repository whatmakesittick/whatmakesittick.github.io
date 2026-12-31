import { describe, expect, it } from 'vitest';
import { CHURCHILL, FLARE, FLARE_KM, NIGHT_STAND_KM } from './scale';
import { elevationDeg, siteAt, standFacts } from './viewing';

describe('what stands above the horizon', () => {
  it.each([
    [0, 90],
    [40, 68],
    [82, 51],
    [100, 45],
    [200, 26],
    [300, 17],
    [500, 9],
    [800, 3.6],
    [1130, 0],
  ])('is %s km away and %s degrees up', (distance, angle) => {
    expect(Math.abs(elevationDeg(distance, FLARE_KM) - angle)).toBeLessThan(0.5);
  });

  it('reaches further for red light', () => {
    expect(elevationDeg(2190, 400)).toBeGreaterThan(0);
    expect(elevationDeg(2210, 400)).toBeLessThan(0);
  });

  it('changes its name on the way south', () => {
    expect([0, 30, 60, 100, 200, 500, 800].map((km) => standFacts(km).look)).toEqual([
      'crown',
      'crown',
      'high',
      'band',
      'band',
      'low',
      'glow',
    ]);
    expect(standFacts(NIGHT_STAND_KM).look).toBe('high');
  });

  it('starts under the flare and passes Churchill', () => {
    expect(siteAt(0).latitude).toBeCloseTo(FLARE.latitude);
    expect(siteAt(0).longitude).toBeCloseTo(FLARE.longitude);
    const { latitude, longitude } = siteAt(NIGHT_STAND_KM);
    expect(latitude).toBeCloseTo(CHURCHILL.latitude, 1);
    expect(longitude).toBeCloseTo(CHURCHILL.longitude, 1);
    expect(siteAt(800).latitude).toBeLessThan(53);
  });
});
