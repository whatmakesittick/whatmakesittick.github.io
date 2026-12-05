import { describe, expect, it } from 'vitest';
import { aboveShare, seaLevelAt, sunGain } from './waterLight';

describe('water light', () => {
  it('switches the mood on the camera height with a short blend', () => {
    expect(aboveShare(-1)).toBe(0);
    expect(aboveShare(1)).toBe(1);
    expect(aboveShare(0)).toBeCloseTo(0.5);
  });

  it('keeps the swell low enough for a resting whale to show her back', () => {
    const levels = Array.from({ length: 200 }, (_, k) => seaLevelAt(k * 3.7, k * 1.3, k * 0.4));
    expect(Math.max(...levels.map(Math.abs))).toBeLessThan(0.4);
  });

  it('dims the sun steadily as daylight fades', () => {
    expect(sunGain(1)).toBeGreaterThan(sunGain(0.4));
    expect(sunGain(0.4)).toBeGreaterThan(sunGain(0.01));
    expect(sunGain(0)).toBe(0);
  });
});
