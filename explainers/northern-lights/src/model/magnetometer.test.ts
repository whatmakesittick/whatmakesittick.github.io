import { describe, expect, it } from 'vitest';
import { DEEPEST_NT, TRACE_POINTS, dropAt, traceOf } from './magnetometer';

describe('the magnetometer at Rankin Inlet', () => {
  it('is quiet until almost five minutes after the snap', () => {
    [-600, 0, 225, 267].forEach((seconds) => expect(dropAt(seconds, true)).toBeCloseTo(0));
    expect(dropAt(400, true)).toBeLessThan(-20);
  });

  it('is lowest ten minutes after the first light', () => {
    expect(dropAt(694, true)).toBe(DEEPEST_NT);
    expect(Math.min(...traceOf(true).map(([, value]) => value))).toBeGreaterThanOrEqual(DEEPEST_NT);
    expect(694 - 96).toBeCloseTo(600, -1);
  });

  it('stays flat when there is no snap', () => {
    const trace = traceOf(false);
    expect(trace).toHaveLength(TRACE_POINTS);
    expect(trace.every(([, value]) => value === 0)).toBe(true);
  });
});
