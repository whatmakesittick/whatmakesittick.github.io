import { describe, expect, it } from 'vitest';
import {
  DAY_SPREAD_C,
  SPREAD_RANGE,
  baseOf,
  funnelAxisAt,
  funnelInAir,
  reachOfTip,
  tipOfReach,
  touchesGround,
} from './funnel';

const STEPS = Array.from(
  { length: (SPREAD_RANGE.max - SPREAD_RANGE.min) / SPREAD_RANGE.step + 1 },
  (_, index) => SPREAD_RANGE.min + index * SPREAD_RANGE.step,
);

describe('the funnel as a cloud', () => {
  it('puts the cloud base 125 m higher for every degree', () => {
    expect([4, 8, 12, 16].map(baseOf)).toEqual([500, 1000, 1500, 2000]);
  });

  it('has the measured foot on that day and just reaches the ground', () => {
    const { footM, tipM } = funnelInAir(DAY_SPREAD_C);
    expect(footM).toBeCloseTo(155, 6);
    expect(tipM).toBeLessThan(0);
    expect(funnelInAir(DAY_SPREAD_C + 1).tipM).toBeGreaterThan(0);
  });

  it('is fat in damp air and hangs high in dry air', () => {
    expect(funnelInAir(SPREAD_RANGE.min).footM).toBeGreaterThan(380);
    expect(funnelInAir(SPREAD_RANGE.max)).toMatchObject({ footM: 0 });
    expect(Math.round(funnelInAir(SPREAD_RANGE.max).tipM / 10)).toBe(92);
  });

  it('only ever draws back while the air gets drier', () => {
    STEPS.map(funnelInAir).reduce((before, now) => {
      expect(now.footM).toBeLessThanOrEqual(before.footM);
      expect(now.tipM).toBeGreaterThan(before.tipM);
      expect(now.reach).toBeLessThanOrEqual(before.reach);
      return now;
    });
  });

  it('knows how far the tip is from its reach, and back', () => {
    expect(Math.round(tipOfReach(1000, 0.59))).toBe(205);
    expect(reachOfTip(1000, tipOfReach(1000, 0.4))).toBeCloseTo(0.4, 9);
    expect(touchesGround({ tipM: -180, body: 1 })).toBe(true);
    expect(touchesGround({ tipM: 62, body: 1 })).toBe(false);
  });

  it('runs from the foot to the cloud along a bent line', () => {
    const shape = { foot: [-150, 130], bend: [40, 0], rope: 0 } as const;
    expect(funnelAxisAt(shape, 1000, 0)).toEqual([-150, 130]);
    const [x, z] = funnelAxisAt(shape, 1000, 900);
    expect(Math.hypot(x, z)).toBeLessThan(1e-6);
  });
});
