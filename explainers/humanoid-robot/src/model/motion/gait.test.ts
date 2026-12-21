import { describe, expect, it } from 'vitest';
import { toDegrees } from '@core/math';
import { STANCE_SHARE } from './gaitCurve';
import { CALIBRATION, calibrate, stanceKnee } from './gait';

const SAMPLES = 100;
const STANCE_KNEE_MIN_DEG = 15;
const MAX_TILT_OFFSET_DEG = 15;
const STORED_DIGITS = 12;

describe('gait rule', () => {
  it('bends the stance knee so it never straightens past 15 degrees', () => {
    const knees = Array.from({ length: SAMPLES }, (_, i) =>
      toDegrees(stanceKnee((STANCE_SHARE * i) / SAMPLES)),
    );
    expect(Math.min(...knees)).toBeGreaterThanOrEqual(STANCE_KNEE_MIN_DEG);
  });

  it('calibrates a small pelvis tilt offset and a step scale near the measured one', () => {
    expect(Math.abs(toDegrees(CALIBRATION.tilt))).toBeLessThan(MAX_TILT_OFFSET_DEG);
    expect(CALIBRATION.scale).toBeGreaterThan(0.8);
    expect(CALIBRATION.scale).toBeLessThan(1.2);
  });

  it('stores the calibration the gait data and the leg give today', () => {
    const fresh = calibrate();
    expect(CALIBRATION.scale).toBeCloseTo(fresh.scale, STORED_DIGITS);
    expect(CALIBRATION.tilt).toBeCloseTo(fresh.tilt, STORED_DIGITS);
    expect(CALIBRATION.knee).toBeCloseTo(fresh.knee, STORED_DIGITS);
  });
});
