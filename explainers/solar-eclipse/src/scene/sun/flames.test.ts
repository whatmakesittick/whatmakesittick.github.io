import { describe, expect, it } from 'vitest';
import { SUN_KM } from '../../model';
import { FLAMES } from './flames';

describe('the prominences', () => {
  it('are between 10,000 and 100,000 km high', () => {
    FLAMES.forEach(({ high }) => {
      expect(high * SUN_KM).toBeGreaterThan(10_000);
      expect(high * SUN_KM).toBeLessThan(100_000);
    });
  });

  it('do not overlap', () => {
    const edges = FLAMES.map(({ angle, wide }) => {
      const half = (wide * 180) / Math.PI;
      return [angle - half, angle + half];
    }).toSorted(([a], [b]) => a - b);
    edges.slice(1).forEach(([start], index) => expect(start).toBeGreaterThan(edges[index][1]));
  });
});
