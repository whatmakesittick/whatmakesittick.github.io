import { describe, expect, it } from 'vitest';
import { GRIND, shotAt } from './grind';

describe('shotAt', () => {
  it('takes 30 s at the reference grind', () => {
    const shot = shotAt(GRIND.referenceUm);
    expect(shot.shotSeconds).toBeCloseTo(30, 5);
    expect(shot.verdict).toBe('good');
  });

  it('runs too fast when coarse', () => {
    const shot = shotAt(700);
    expect(shot.shotSeconds).toBeLessThan(25);
    expect(shot.verdict).toBe('tooCoarse');
  });

  it('runs too slow when fine', () => {
    const shot = shotAt(250);
    expect(shot.shotSeconds).toBeGreaterThan(60);
    expect(shot.verdict).toBe('tooFine');
  });

  it('quarters the flow when the grains halve', () => {
    expect(shotAt(200).flowGps).toBeCloseTo(shotAt(400).flowGps / 4, 6);
  });
});
