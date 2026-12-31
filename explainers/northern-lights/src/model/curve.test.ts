import { describe, expect, it } from 'vitest';
import { linearCurve, smoothCurve } from './curve';
import type { Key } from './curve';

const KEYS: readonly Key[] = [
  [0, 1],
  [2, 1],
  [4, 5],
  [10, 2],
];

describe.each([
  ['the straight curve', linearCurve(KEYS)],
  ['the smooth curve', smoothCurve(KEYS)],
])('%s', (_name, curve) => {
  it('meets every key and stays there outside', () => {
    KEYS.forEach(([at, value]) => expect(curve(at)).toBeCloseTo(value));
    expect(curve(-5)).toBeCloseTo(1);
    expect(curve(99)).toBeCloseTo(2);
  });

  it('never swings past its keys', () => {
    for (let at = 0; at <= 10; at += 0.05) {
      expect(curve(at)).toBeGreaterThan(1 - 1e-9);
      expect(curve(at)).toBeLessThan(5 + 1e-9);
    }
  });
});

describe('the smooth curve', () => {
  it('has no corner at a key', () => {
    const curve = smoothCurve(KEYS);
    [2, 4].forEach((at) => {
      const [before, after] = [curve(at) - curve(at - 1e-4), curve(at + 1e-4) - curve(at)];
      expect(Math.abs(after - before)).toBeLessThan(1e-6);
    });
  });
});
