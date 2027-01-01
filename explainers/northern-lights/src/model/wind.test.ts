import { describe, expect, it } from 'vitest';
import { NOSE_RE, NIGHT_KMS, SHOCK_RE, edgeRe, windAt, windFactsOf } from './wind';

describe('the solar wind', () => {
  it.each([
    [300, 5.8, 74_500, 83],
    [390, 4.4, 68_300, 64],
    [500, 3.5, 62_800, 50],
    [700, 2.5, 56_200, 36],
    [900, 1.9, 51_600, 28],
  ])('at %s km/s takes %s days and stops %s km away', (kms, days, shield, minutes) => {
    const { travelDays, shieldKm, warningMinutes } = windFactsOf(kms);
    expect(travelDays).toBeCloseTo(days, 1);
    expect(Math.round(shieldKm / 100) * 100).toBe(shield);
    expect(Math.round(warningMinutes)).toBe(minutes);
  });

  it('stands where it was measured on that night', () => {
    const { noseRe, shockRe } = windAt(NIGHT_KMS, 0, true);
    expect(noseRe).toBeCloseTo(NOSE_RE);
    expect(shockRe).toBeCloseTo(SHOCK_RE);
  });

  it('opens the edge of the shield towards the tail', () => {
    expect(edgeRe(10, 0)).toBeCloseTo(10);
    expect(edgeRe(10, Math.PI / 2)).toBeCloseTo(15.2, 1);
    expect(edgeRe(10, 2.2)).toBeGreaterThan(edgeRe(10, 2));
  });

  it('carries its particles as far as the clock has run', () => {
    expect(windAt(400, -10, true).travelKm).toBe(-4000);
    expect(windAt(400, 60, false)).toMatchObject({ travelKm: 24_000, south: false });
  });
});
