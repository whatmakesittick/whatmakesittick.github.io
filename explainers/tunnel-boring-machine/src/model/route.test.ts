import { describe, expect, it } from 'vitest';
import { axisYAt, depthBelowSurface, faceSoilAt, gradeAt, layerAt, surfaceAt } from './route';

describe('route', () => {
  it('runs from the deepest point to the final shaft', () => {
    expect(axisYAt(6000)).toBeCloseTo(-81.3, 6);
    expect(axisYAt(0)).toBeCloseTo(-16.7, 6);
    expect(depthBelowSurface(6000)).toBeCloseTo(89, 6);
    expect(depthBelowSurface(0)).toBeCloseTo(27.4, 6);
  });

  it('never climbs steeper than 20 per mille', () => {
    for (let d = 0; d <= 6000; d += 5) expect(Math.abs(gradeAt(d))).toBeLessThan(0.02);
  });

  it('passes from river to bank, levee and land', () => {
    expect(surfaceAt(3000)).toEqual({ kind: 'river', groundY: -15, waterY: 0 });
    expect(surfaceAt(1800).kind).toBe('bank');
    expect(surfaceAt(1675)).toEqual({ kind: 'levee', groundY: 8, waterY: null });
    expect(surfaceAt(500)).toEqual({ kind: 'land', groundY: 3, waterY: null });
  });

  it('puts the deep face in the chosen soil and the shaft face in silt', () => {
    expect(layerAt(-81.3)).toBe('deep');
    expect(faceSoilAt(6000, 'clay')).toBe('clay');
    expect(faceSoilAt(0, 'clay')).toBe('silt');
  });
});
