import { describe, expect, it } from 'vitest';
import { FULL_TURN } from '@core/math';
import { ATTRIBUTION, GAIT_CURVE_KEYS, GAIT_DATA, SOURCE_SHA256 } from './gaitData';
import type { FourierFit, GaitCurveKey } from './gaitData';

const HARMONICS = 6;
const SAMPLES = 100;
const TARGET_SPEED_MPS = 0.57;
const SPEED_TOLERANCE_MPS = 0.05;
const STANCE_SHARE_RANGE = [0.55, 0.7] as const;
const EARLY_STANCE_END = 0.3;

function valueAt(fit: FourierFit, share: number): number {
  return fit.cos.reduce((sum, c, i) => {
    const angle = FULL_TURN * (i + 1) * share;
    return sum + c * Math.cos(angle) + fit.sin[i] * Math.sin(angle);
  }, fit.a0);
}

function sampled(key: GaitCurveKey): number[] {
  return Array.from({ length: SAMPLES }, (_, i) => valueAt(GAIT_DATA.curves[key], i / SAMPLES));
}

function shareOfMax(values: readonly number[]): number {
  return values.indexOf(Math.max(...values)) / SAMPLES;
}

function shareOfMin(values: readonly number[]): number {
  return values.indexOf(Math.min(...values)) / SAMPLES;
}

describe('gait data', () => {
  it('records the attribution and the source hash', () => {
    expect(ATTRIBUTION).toContain('doi:10.7717/peerj.4640');
    expect(ATTRIBUTION).toContain('10.6084/m9.figshare.5722711');
    expect(ATTRIBUTION).toContain('CC BY 4.0');
    expect(ATTRIBUTION).toMatch(/Averaged and refitted for display\.$/);
    expect(SOURCE_SHA256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('holds a six-harmonic fit for every curve', () => {
    expect(Object.keys(GAIT_DATA.curves).sort()).toEqual([...GAIT_CURVE_KEYS].sort());
    GAIT_CURVE_KEYS.forEach((key) => {
      const { a0, cos, sin } = GAIT_DATA.curves[key];
      expect(cos).toHaveLength(HARMONICS);
      expect(sin).toHaveLength(HARMONICS);
      [a0, ...cos, ...sin].forEach((value) => expect(Number.isFinite(value)).toBe(true));
    });
  });

  it('describes the slow treadmill walk', () => {
    expect(GAIT_DATA.subjects).toBeGreaterThan(0);
    expect(Math.abs(GAIT_DATA.speedMps - TARGET_SPEED_MPS)).toBeLessThanOrEqual(
      SPEED_TOLERANCE_MPS,
    );
    expect(GAIT_DATA.strideSeconds).toBeGreaterThan(0);
    expect(GAIT_DATA.stanceShare).toBeGreaterThan(STANCE_SHARE_RANGE[0]);
    expect(GAIT_DATA.stanceShare).toBeLessThan(STANCE_SHARE_RANGE[1]);
  });

  it('bends the knee most in swing', () => {
    const knee = sampled('kneeFlex');
    const swingPeak = Math.max(...knee.slice(Math.ceil(GAIT_DATA.stanceShare * SAMPLES)));
    expect(shareOfMax(knee)).toBeGreaterThan(GAIT_DATA.stanceShare);
    expect(swingPeak).toBeGreaterThan(Math.max(...knee.slice(0, SAMPLES / 2)));
  });

  it('follows the signs of a right stride from heel strike', () => {
    const hip = sampled('hipFlex');
    expect(hip[0]).toBeGreaterThan(0);
    expect(shareOfMin(hip)).toBeGreaterThan(EARLY_STANCE_END);
    expect(shareOfMin(hip)).toBeLessThan(GAIT_DATA.stanceShare);
    expect(shareOfMax(sampled('ankleDorsi'))).toBeLessThan(GAIT_DATA.stanceShare);
    expect(shareOfMax(sampled('pelvisObliquity'))).toBeLessThan(EARLY_STANCE_END);
    expect(shareOfMax(sampled('hipAdd'))).toBeLessThan(EARLY_STANCE_END);
  });
});
