import { describe, expect, it } from 'vitest';
import type { OceanChoices, OceanReading } from '../ids';
import { readOcean } from '../model/ocean';
import { UNITS_PER_LAYER_METRE, levelToY, sampleAt } from '../model/scale';
import { SETTLE_SECONDS, SettlingOcean, borderYAt, layerY, surfaceYAt } from './drawnOcean';

const EVENT: OceanChoices = { year: 'el-nino', waves: 'series', wind: null };
const EAST_E = 270;

function at(month: number, change: Partial<OceanChoices> = {}): OceanReading {
  return readOcean(month, { ...EVENT, ...change });
}

function eastDepth(ocean: SettlingOcean): number {
  return sampleAt(ocean.drawn.depthM, EAST_E);
}

describe('the settling ocean', () => {
  it('copies the reading it is given', () => {
    const reading = at(3);
    const ocean = new SettlingOcean(reading, false);
    const depth = eastDepth(ocean);
    reading.depthM.fill(0);
    expect(eastDepth(ocean)).toBe(depth);
  });

  it('follows a scrub at once and eases a jump', () => {
    const ocean = new SettlingOcean(at(3), false);
    ocean.take(at(3.9));
    expect(ocean.isSettled).toBe(true);
    ocean.take(at(10.5));
    expect(ocean.isSettled).toBe(false);
    ocean.advance(SETTLE_SECONDS / 2);
    expect(ocean.isSettled).toBe(false);
    ocean.advance(SETTLE_SECONDS / 2);
    expect(ocean.isSettled).toBe(true);
    expect(eastDepth(ocean)).toBeCloseTo(sampleAt(at(10.5).depthM, EAST_E), 3);
  });

  it('eases a new run and a new wind, and aims at the newest state', () => {
    const ocean = new SettlingOcean(at(0.5, { wind: 6 }), false);
    ocean.take(at(0.5, { wind: 1 }));
    expect(ocean.isSettled).toBe(false);
    ocean.advance(SETTLE_SECONDS / 2);
    ocean.take(at(0.5, { year: 'la-nina' }));
    ocean.advance(SETTLE_SECONDS / 2);
    expect(ocean.isSettled).toBe(true);
    const goal = at(0.5, { year: 'la-nina' });
    expect(eastDepth(ocean)).toBeCloseTo(sampleAt(goal.depthM, EAST_E), 3);
  });

  it('never eases when motion is reduced', () => {
    const ocean = new SettlingOcean(at(3), true);
    ocean.take(at(17));
    expect(ocean.isSettled).toBe(true);
  });
});

describe('the border', () => {
  it('stays below the surface in every month', () => {
    for (let month = 0; month <= 24; month += 0.25) {
      const { drawn } = new SettlingOcean(at(month), true);
      for (let lonE = 120; lonE <= 280; lonE += 5) {
        expect(borderYAt(drawn, lonE)).toBeLessThan(surfaceYAt(drawn, lonE));
      }
    }
  });

  it('keeps its depth scale where the layer is thick', () => {
    expect(layerY(150, levelToY(20))).toBeCloseTo(-150 * UNITS_PER_LAYER_METRE, 6);
  });

  it('is deep in the east in November 1997, usual in January and shallow a year later', () => {
    const depth = (month: number) => eastDepth(new SettlingOcean(at(month), true));
    const usual = eastDepth(new SettlingOcean(at(0.5, { year: 'normal' }), true));
    expect(depth(10.5)).toBeGreaterThan(usual * 1.7);
    expect(Math.abs(depth(12.5) - usual)).toBeLessThan(usual * 0.35);
    expect(depth(22.5)).toBeLessThan(usual * 0.7);
  });
});
