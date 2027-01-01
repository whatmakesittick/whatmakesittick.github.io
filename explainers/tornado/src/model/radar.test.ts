import { describe, expect, it } from 'vitest';
import { CHEYENNE_KM, RADAR_RANGE, beamAt } from './radar';

const PRINTED = [
  [30, 315, 70, 560, 480],
  [60, 735, 250, 1220, 970],
  [70, 900, 330, 1460, 1130],
  [100, 1460, 650, 2270, 1610],
  [150, 2630, 1420, 3840, 2420],
  [200, 4100, 2490, 5710, 3230],
] as const;

describe('the radar beam', () => {
  it.each(PRINTED)('passes at %i km as high as the sheet says', (km, centre, low, high, wide) => {
    const { centreM, bottomM, topM, widthM } = beamAt(km);
    expect(Math.abs(centreM - centre)).toBeLessThan(6);
    expect(Math.abs(bottomM - low)).toBeLessThan(8);
    expect(Math.abs(topM - high)).toBeLessThan(8);
    expect(Math.abs(widthM - wide)).toBeLessThan(8);
  });

  it('climbs and spreads all the way out', () => {
    for (let km = RADAR_RANGE.min; km < RADAR_RANGE.max; km += RADAR_RANGE.step) {
      const [now, next] = [beamAt(km), beamAt(km + RADAR_RANGE.step)];
      expect(next.centreM).toBeGreaterThan(now.centreM);
      expect(next.widthM).toBeGreaterThan(now.widthM);
      expect(now.bottomM).toBeLessThan(now.centreM);
    }
  });

  it('sees less and less of the ground', () => {
    expect([20, CHEYENNE_KM, 230].map((km) => beamAt(km).sight)).toEqual(['low', 'middle', 'high']);
  });
});
