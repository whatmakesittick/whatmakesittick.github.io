import { toDegrees } from '@core/math';
import { describe, expect, it } from 'vitest';
import { toKmh } from './scale';
import { SHIP_DESCENT, SHIP_STEPS, flapsAt, shipSpeedAt, shipTiltAt } from './ship';

describe('ship descent', () => {
  it('falls belly first at the Flight 5 ship speed', () => {
    expect(toKmh(shipSpeedAt(-25))).toBeCloseTo(338, 9);
    expect(toDegrees(shipTiltAt(-25))).toBeCloseTo(-90, 9);
  });

  it('brakes to 67 km/h in the 8 s after the relight, then to a hover', () => {
    expect(toKmh(shipSpeedAt(SHIP_STEPS.settled))).toBeCloseTo(67, 9);
    expect(toKmh(shipSpeedAt(-1))).toBeLessThan(3);
    expect(shipSpeedAt(0)).toBe(0);
  });

  it('relights low enough for the Flight 5 bound', () => {
    expect(SHIP_DESCENT.heightAt(SHIP_STEPS.burn)).toBeLessThan(650);
  });

  it('is upright with its flaps stowed after the flip', () => {
    expect(flapsAt(SHIP_STEPS.upright)).toBe(1);
    expect(Math.abs(toDegrees(shipTiltAt(SHIP_STEPS.settled)))).toBeLessThan(3.01);
  });
});
