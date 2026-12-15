import { describe, expect, it } from 'vitest';
import { monotoneCubic } from './curve';

const SAMPLES = [
  [-10, 100],
  [-5, 40],
  [-2, 10],
  [0, 0],
] as const;

describe('monotoneCubic', () => {
  const curve = monotoneCubic(SAMPLES);

  it('passes through every sample', () => {
    SAMPLES.forEach(([time, value]) => expect(curve.valueAt(time)).toBeCloseTo(value, 9));
  });

  it('never overshoots between falling samples', () => {
    for (let time = -10; time < 0; time += 0.05) {
      expect(curve.valueAt(time + 0.05)).toBeLessThanOrEqual(curve.valueAt(time) + 1e-9);
    }
  });

  it('gives the slope of its own values', () => {
    const step = 1e-4;
    [-8, -4, -1].forEach((time) =>
      expect(curve.slopeAt(time)).toBeCloseTo(
        (curve.valueAt(time + step) - curve.valueAt(time - step)) / (2 * step),
        4,
      ),
    );
  });
});
