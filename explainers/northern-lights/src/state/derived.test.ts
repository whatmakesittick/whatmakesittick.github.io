import { describe, expect, it } from 'vitest';
import { ENERGY_STEPS, OPENING, ionisationOf, stopKm } from '../model';
import {
  brightestKm,
  createAssemblyState,
  isSouth,
  liveBrightness,
  liveDrop,
  liveEvent,
} from './derived';

describe('the moment', () => {
  it('follows the clock while the wind points south', () => {
    const events = [4, 22, 32, 38, 50, 90].map((phase) => liveEvent({ imf: 'south', phase }));
    expect(new Set(events).size).toBeGreaterThan(4);
    expect(liveDrop({ imf: 'south', phase: 75 })).toBeLessThan(-50);
    expect(liveBrightness({ imf: 'south', phase: 56 })).toBeGreaterThan(
      liveBrightness({ imf: 'south', phase: 10 }),
    );
  });

  it('stays calm while the wind points north', () => {
    expect(isSouth({ imf: 'north' })).toBe(false);
    [0, 22, 50, 70, 100].forEach((phase) => {
      expect(liveEvent({ imf: 'north', phase })).toBe('calm');
      expect(Math.abs(liveDrop({ imf: 'north', phase }))).toBeLessThan(10);
    });
  });

  it('hands the scene the moment of the store', () => {
    const state = createAssemblyState({ ...OPENING, phase: 54, playing: true });
    expect(state).toMatchObject({ unit: 54, view: 'sky' });
  });
});

describe('where the electrons glow most', () => {
  it('is the brightest tenth of a kilometre, close to where they stop', () => {
    ENERGY_STEPS.forEach((keV) => {
      const glow = ionisationOf(keV);
      const best = brightestKm(keV);
      expect(Math.abs(best - stopKm(keV))).toBeLessThanOrEqual(0.5);
      expect(glow(best)).toBeGreaterThanOrEqual(glow(stopKm(keV)));
    });
  });

  it('is lower for faster electrons', () => {
    const heights = ENERGY_STEPS.map(brightestKm);
    heights.slice(1).forEach((km, index) => expect(km).toBeLessThan(heights[index]));
  });
});
