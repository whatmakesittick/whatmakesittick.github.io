import { describe, expect, it } from 'vitest';
import { cumulativeIntegral, monotoneCurve } from './curve';

describe('monotoneCurve', () => {
  const curve = monotoneCurve([
    [0, 0],
    [1, 10],
    [2, 10],
    [4, 30],
  ]);

  it('passes through the knots and holds the ends', () => {
    expect(curve(1)).toBeCloseTo(10);
    expect(curve(4)).toBeCloseTo(30);
    expect(curve(-1)).toBe(0);
    expect(curve(9)).toBe(30);
  });

  it('never overshoots a flat stretch', () => {
    for (let x = 1; x <= 2; x += 0.05) expect(curve(x)).toBeCloseTo(10, 9);
  });

  it('stays monotone between rising knots', () => {
    let previous = -Infinity;
    for (let x = 0; x <= 4; x += 0.01) {
      expect(curve(x)).toBeGreaterThanOrEqual(previous - 1e-9);
      previous = curve(x);
    }
  });
});

describe('cumulativeIntegral', () => {
  it('integrates a line exactly', () => {
    const table = cumulativeIntegral((x) => 2 * x, 3, 0.1);
    expect(table.total).toBeCloseTo(9, 9);
    expect(table.at(1.5)).toBeCloseTo(2.25, 2);
  });
});
