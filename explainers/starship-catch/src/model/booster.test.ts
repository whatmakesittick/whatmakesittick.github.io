import { toDegrees } from '@core/math';
import { describe, expect, it } from 'vitest';
import {
  BOOSTER_DESCENT,
  BOOSTER_SPEED_SAMPLES_KMH,
  BOOSTER_STEPS,
  boosterPathAngleAt,
  boosterSpeedAt,
  boosterTiltAt,
  fallAngleAt,
} from './booster';
import { MAX_LEAN_DEG } from './constants';
import { toKmh } from './scale';

const KM = 1000;
const WEBCAST_HEIGHTS_KM = [
  [-58, 23],
  [-48, 12.5],
  [-38, 6],
] as const;

describe('booster descent', () => {
  it('follows the Flight 5 speed readings', () => {
    BOOSTER_SPEED_SAMPLES_KMH.filter(([time]) => time >= -58).forEach(([time, kmh]) =>
      expect(toKmh(boosterSpeedAt(time))).toBeCloseTo(kmh, 6),
    );
  });

  it('stays within about a kilometre of the webcast heights', () => {
    WEBCAST_HEIGHTS_KM.forEach(([time, km]) =>
      expect(Math.abs(BOOSTER_DESCENT.heightAt(time) / KM - km)).toBeLessThanOrEqual(1.05),
    );
  });

  it('relights about 1 to 2 km up', () => {
    const height = BOOSTER_DESCENT.heightAt(BOOSTER_STEPS.relight) / KM;
    expect(height).toBeGreaterThan(1.6);
    expect(height).toBeLessThan(2.3);
  });

  it('comes in from several kilometres offshore and straightens before relight', () => {
    expect(BOOSTER_DESCENT.offsetAt(-58) / KM).toBeGreaterThan(5);
    expect(fallAngleAt(-28)).toBe(0);
    expect(boosterPathAngleAt(-27)).toBe(0);
  });

  it('points its engines into the airflow while it falls', () => {
    [-58, -45, -35].forEach((time) =>
      expect(boosterTiltAt(time)).toBeCloseTo(-fallAngleAt(time), 9),
    );
  });

  it('leans only a little while it steers in', () => {
    for (let time = BOOSTER_STEPS.relight; time < 0; time += 0.1)
      expect(Math.abs(toDegrees(boosterTiltAt(time)))).toBeLessThanOrEqual(MAX_LEAN_DEG + 1e-9);
  });

  it('arrives at walking pace', () => {
    expect(toKmh(boosterSpeedAt(-3))).toBeLessThan(7);
    expect(boosterSpeedAt(0)).toBe(0);
  });
});
