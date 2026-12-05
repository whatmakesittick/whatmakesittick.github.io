import { describe, expect, it } from 'vitest';
import { moodAt } from './mood';

function brightness(depthM: number): number {
  const mood = moodAt(depthM, 1);
  return mood.side.r + mood.side.g + mood.side.b;
}

describe('sea mood', () => {
  it('darkens steadily with depth', () => {
    const depths = [0, 10, 50, 200, 500, 900, 1500];
    const values = depths.map(brightness);
    values.slice(1).forEach((value, k) => expect(value).toBeLessThanOrEqual(values[k]));
  });

  it('shows light shafts near the surface only', () => {
    expect(moodAt(10, 1).shafts).toBeGreaterThan(0.5);
    expect(moodAt(200, 1).shafts).toBe(0);
  });

  it('lights the snow and sparks in the deep', () => {
    expect(moodAt(10, 1).sparks).toBe(0);
    expect(moodAt(900, 1).sparks).toBe(1);
    expect(moodAt(900, 1).lamp).toBeGreaterThan(moodAt(50, 1).lamp);
  });

  it('dims the shallow water at night', () => {
    expect(moodAt(10, 0).sun.r).toBe(0);
    expect(moodAt(10, 0).side.b).toBeLessThan(moodAt(10, 1).side.b);
  });

  it('clamps depths outside the table', () => {
    expect(moodAt(-5, 1).shafts).toBe(moodAt(0, 1).shafts);
    expect(moodAt(5000, 1).lamp).toBe(1);
  });
});
