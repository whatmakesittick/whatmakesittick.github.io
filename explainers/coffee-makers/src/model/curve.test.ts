import { describe, expect, it } from 'vitest';
import { rampShare, sampleCurve } from './curve';
import type { Curve } from './curve';

const CURVE: Curve = [
  [0, 0],
  [10, 5],
  [20, 1],
];

describe('curve', () => {
  it('passes through its points', () => {
    CURVE.forEach(([x, y]) => expect(sampleCurve(CURVE, x)).toBe(y));
  });

  it('interpolates between points', () => {
    expect(sampleCurve(CURVE, 5)).toBe(2.5);
    expect(sampleCurve(CURVE, 15)).toBe(3);
  });

  it('holds the end values outside the curve', () => {
    expect(sampleCurve(CURVE, -1)).toBe(0);
    expect(sampleCurve(CURVE, 30)).toBe(1);
  });

  it('ramps a share between two marks', () => {
    expect(rampShare(5, 10, 20)).toBe(0);
    expect(rampShare(15, 10, 20)).toBe(0.5);
    expect(rampShare(25, 10, 20)).toBe(1);
  });
});
