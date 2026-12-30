import { describe, expect, it } from 'vitest';
import { LAMP } from '../constants';
import { flashAt, sizeOf } from './lights';

describe('the light of Tarifa', () => {
  it('flashes three times in ten seconds and then stays dark', () => {
    const samples = Array.from({ length: 1000 }, (_, step) => flashAt(step / 100));
    const starts = samples.filter((share, step) => share > 0 && !(samples[step - 1] > 0));
    expect(starts).toHaveLength(3);
    expect(Math.max(...samples)).toBeCloseTo(1);
    expect(Math.max(...samples.slice(500))).toBe(0);
  });

  it('repeats itself', () => {
    expect(flashAt(LAMP.periodS + 0.2)).toBeCloseTo(flashAt(0.2));
  });
});

describe('the dots of the sky', () => {
  it('are larger for brighter bodies', () => {
    expect(sizeOf(-3.9)).toBeGreaterThan(sizeOf(-1.5));
    expect(sizeOf(-1.5)).toBeGreaterThan(sizeOf(1.4));
    expect(sizeOf(5)).toBe(sizeOf(2));
  });
});
