import { describe, expect, it } from 'vitest';
import { rootOf, smoothCurve, valueAt } from './tables';
import type { Knots } from './tables';

const KNOTS: Knots = [
  [0, 0],
  [2, 0],
  [3, 10],
  [5, 12],
  [8, 4],
  [9, 4],
];
const STEP = 0.001;

function samples(from: number, to: number, step = STEP): readonly number[] {
  return Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
}

describe('tables', () => {
  it('draws straight lines between knots and stays level outside them', () => {
    expect(valueAt(KNOTS, 2.5)).toBe(5);
    expect([valueAt(KNOTS, -1), valueAt(KNOTS, 99)]).toEqual([0, 4]);
  });

  it('goes smoothly through every knot', () => {
    const curve = smoothCurve(KNOTS);
    KNOTS.forEach(([at, value]) => expect(curve(at)).toBeCloseTo(value, 9));
    expect([curve(-1), curve(99)]).toEqual([0, 4]);
  });

  it('never swings past a knot and never jumps, also in its slope', () => {
    const curve = smoothCurve(KNOTS);
    const values = samples(0, 9).map(curve);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThanOrEqual(12);
    const steps = values.slice(1).map((value, at) => value - values[at]);
    steps
      .slice(1)
      .forEach((step, at) => expect(Math.abs(step - steps[at])).toBeLessThan(40 * STEP ** 2 * 2));
  });

  it('finds where a rising curve has a value', () => {
    const curve = smoothCurve(KNOTS);
    expect(curve(rootOf(curve, 7, 2, 5))).toBeCloseTo(7, 9);
  });
});
