import { describe, expect, it } from 'vitest';
import { SOIL_IDS } from '../ids';
import { faceResponse, faceState, supportWindow } from './pressure';

describe('pressure', () => {
  it('matches the spec checks at the deepest point and near the shaft', () => {
    const deep = supportWindow(6000, 'sand');
    expect(deep.waterKpa).toBeCloseTo(797.6, 1);
    expect(deep.minKpa).toBeCloseTo(926.8, 1);
    expect(deep.maxKpa).toBeCloseTo(1215.3, 1);
    expect(deep.workingKpa).toBeCloseTo(1013.4, 1);
    const shaft = supportWindow(10, 'sand');
    expect(shaft.minKpa).toBeCloseTo(276.3, 1);
    expect(shaft.maxKpa).toBeCloseTo(286.05, 1);
    expect(shaft.workingKpa).toBeCloseTo(279.2, 1);
  });

  it('keeps an open window all along the route', () => {
    for (const soil of SOIL_IDS) {
      for (let d = 0; d <= 6000; d += 25) {
        const window = supportWindow(d, soil);
        expect(window.maxKpa).toBeGreaterThan(window.minKpa);
      }
    }
  });

  it('runs in or blows out outside the window', () => {
    expect(faceResponse(0.3)).toEqual({ inflow: 0, blowout: 0 });
    expect(faceResponse(-0.5).inflow).toBe(1);
    expect(faceResponse(1.5).blowout).toBe(1);
    expect(faceState(-0.1, false, false)).toBe('low');
    expect(faceState(1.2, true, false)).toBe('released');
    expect(faceState(1.2, true, true)).toBe('open');
  });
});
