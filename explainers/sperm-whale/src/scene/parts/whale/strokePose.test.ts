import { describe, expect, it } from 'vitest';
import { toDegrees } from '@core/math';
import { ADULT_STROKE, StrokePose } from './strokePose';

const SHARES = [0.25, 0.25, 0.36, 0.45, 0.54, 0.61, 0.67, 0.72, 0.77, 0.82, 0.86, 0.9, 0.94];
const LENGTH_M = 12;
const SAMPLES = 64;

function span(values: readonly number[]): number {
  return Math.max(...values) - Math.min(...values);
}

function sampled<T>(read: (phase: number) => T): T[] {
  return Array.from({ length: SAMPLES }, (_, k) => read(k / SAMPLES));
}

describe('stroke pose', () => {
  const pose = new StrokePose(ADULT_STROKE, SHARES, LENGTH_M);

  it('swings the fluke tips about a fifth of the body length', () => {
    const tips = sampled((phase) => pose.height(ADULT_STROKE.tipShare, phase));
    expect(span(tips) / LENGTH_M).toBeCloseTo(ADULT_STROKE.tipPeakToPeakShare, 3);
  });

  it('rocks the front of the trunk about ten degrees peak to peak, nose up at phase zero', () => {
    const fronts = sampled((phase) => toDegrees(pose.apply(phase).angles[1]));
    expect(span(fronts)).toBeGreaterThan(8);
    expect(span(fronts)).toBeLessThan(12);
    expect(fronts.indexOf(Math.max(...fronts))).toBeLessThan(SAMPLES / 8);
  });

  it('keeps the tail in counter-phase with the nose', () => {
    const nose = pose.height(0, 0);
    const tip = pose.height(ADULT_STROKE.tipShare, 0);
    expect(nose).toBeGreaterThan(0);
    expect(tip).toBeLessThan(0);
  });

  it('bends the rear more than the front', () => {
    const front = span(sampled((phase) => pose.apply(phase).angles[2]));
    const rear = span(sampled((phase) => pose.apply(phase).angles[11]));
    expect(rear).toBeGreaterThan(front * 2);
  });

  it('repeats every stroke', () => {
    expect(pose.height(0.8, 0.1)).toBeCloseTo(pose.height(0.8, 1.1), 9);
  });
});
