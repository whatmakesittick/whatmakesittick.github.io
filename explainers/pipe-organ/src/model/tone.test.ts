import { describe, expect, it } from 'vitest';
import { FAMILY_IDS, STOP_IDS } from '../ids';
import { HARMONICS_DB, STOP_GAIN, amplitudes } from './tone';

describe('tone', () => {
  it('has the measured number of harmonics for each family', () => {
    expect(HARMONICS_DB.principal).toHaveLength(11);
    expect(HARMONICS_DB.flute).toHaveLength(6);
    expect(HARMONICS_DB.reed).toHaveLength(12);
  });

  it('turns decibels into amplitudes with the strongest partial at one', () => {
    FAMILY_IDS.forEach((family) => expect(Math.max(...amplitudes(family))).toBe(1));
    expect(amplitudes('principal')[1]).toBeCloseTo(0.126, 3);
    expect(amplitudes('reed').indexOf(1)).toBe(2);
  });

  it('keeps the flute second harmonic far weaker than the principal one', () => {
    expect(amplitudes('flute')[1]).toBeLessThan(amplitudes('principal')[1]);
  });

  it('gives every stop a gain', () => {
    STOP_IDS.forEach((stop) => expect(STOP_GAIN[stop]).toBeGreaterThan(0));
  });
});
