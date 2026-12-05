import { describe, expect, it } from 'vitest';
import { MOOD_STOPS, moodAt } from './mood';

function brightness(depthM: number): number {
  const mood = moodAt(depthM);
  return mood.side.r + mood.side.g + mood.side.b;
}

describe('sea mood', () => {
  it('darkens steadily with depth', () => {
    const depths = [0, 10, 50, 200, 500, 900, 1500];
    const values = depths.map(brightness);
    values.slice(1).forEach((value, k) => expect(value).toBeLessThanOrEqual(values[k]));
  });

  it('shows light shafts near the surface only', () => {
    expect(moodAt(10).shafts).toBeGreaterThan(0.5);
    expect(moodAt(200).shafts).toBe(0);
  });

  it('lights the snow and sparks in the deep', () => {
    expect(moodAt(10).sparks).toBe(0);
    expect(moodAt(900).sparks).toBe(1);
    expect(moodAt(900).lamp).toBeGreaterThan(moodAt(50).lamp);
  });

  it('keeps the deep water a blue black that is lighter above', () => {
    const deep = moodAt(900);
    expect(deep.up.b).toBeGreaterThan(deep.side.b);
    expect(deep.side.b).toBeGreaterThan(0);
    expect(deep.vignette).toBeGreaterThan(moodAt(10).vignette);
  });

  it('keeps an adapted light from above at every depth', () => {
    [20, 60, 400, 900].forEach((depthM) => {
      const top = moodAt(depthM).top;
      expect(top.b).toBeGreaterThan(0.4);
      expect(top.b).toBeGreaterThan(top.r);
    });
  });

  it('clamps depths outside the table', () => {
    expect(moodAt(-5).shafts).toBe(moodAt(0).shafts);
    expect(moodAt(5000).lamp).toBe(MOOD_STOPS[MOOD_STOPS.length - 1].lamp);
  });
});
