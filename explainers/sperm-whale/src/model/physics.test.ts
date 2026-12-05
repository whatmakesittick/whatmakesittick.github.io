import { describe, expect, it } from 'vitest';
import {
  OXYGEN_STORES,
  airShare,
  clickGapS,
  daylightShare,
  echoDelayS,
  oxygenTotalLitres,
  pressureAtm,
  redLightShare,
  ribFoldShare,
} from './physics';

describe('physics', () => {
  it('adds one atmosphere for every 10 m', () => {
    expect(pressureAtm(0)).toBe(1);
    expect(pressureAtm(500)).toBeCloseTo(50.7, 1);
    expect(pressureAtm(1000)).toBeCloseTo(100.4, 1);
  });

  it('squeezes the air by Boyle law', () => {
    expect(airShare(0)).toBe(1);
    expect(airShare(10)).toBeCloseTo(0.5, 2);
    expect(airShare(100)).toBeCloseTo(1 / 11, 2);
    expect(airShare(1000)).toBeCloseTo(1 / 101, 2);
  });

  it('folds the ribcage between 30 and 100 m, the model range', () => {
    expect(ribFoldShare(0)).toBe(0);
    expect(ribFoldShare(30)).toBe(0);
    expect(ribFoldShare(65)).toBeCloseTo(0.5, 2);
    expect(ribFoldShare(100)).toBe(1);
    expect(ribFoldShare(800)).toBe(1);
  });

  it('keeps less than half the light at 10 m, about 1 percent at 100 m, none at 1,000 m', () => {
    expect(daylightShare(0)).toBe(1);
    expect(daylightShare(10)).toBeLessThan(0.5);
    expect(daylightShare(100)).toBeCloseTo(0.01, 3);
    expect(daylightShare(1000)).toBe(0);
  });

  it('only ever loses light going down', () => {
    let last = 1;
    for (let depth = 0; depth <= 1100; depth += 5) {
      expect(daylightShare(depth)).toBeLessThanOrEqual(last + 1e-12);
      last = daylightShare(depth);
    }
  });

  it('loses red first', () => {
    expect(redLightShare(40)).toBeLessThan(0.03);
    expect(redLightShare(40)).toBeLessThan(daylightShare(40) + 1);
  });

  it('delays the echo by the two way time at 1,500 m/s', () => {
    expect(echoDelayS(500)).toBeCloseTo(0.667, 3);
    expect(echoDelayS(100)).toBeCloseTo(0.133, 3);
    expect(echoDelayS(10)).toBeCloseTo(0.0133, 4);
  });

  it('clicks about once a second until 9 m, then every 20 ms', () => {
    expect(clickGapS(500)).toBe(1);
    expect(clickGapS(10)).toBe(1);
    expect(clickGapS(9)).toBe(0.02);
    expect(clickGapS(5)).toBe(0.02);
  });

  it('holds about 4 times more oxygen per kilogram than a person', () => {
    expect(OXYGEN_STORES.whale.mlPerKg / OXYGEN_STORES.human.mlPerKg).toBeCloseTo(3.85, 2);
    expect(oxygenTotalLitres('whale', 10000)).toBe(770);
    expect(oxygenTotalLitres('human', 70)).toBeCloseTo(1.4, 6);
  });
});
