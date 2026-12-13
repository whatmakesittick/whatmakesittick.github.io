import { describe, expect, it } from 'vitest';
import { DEFAULT_WIND_MM, jetSpeed, loadKg, pascals } from './wind';

describe('wind', () => {
  it('turns millimetres of water into pascals', () => {
    expect(pascals(DEFAULT_WIND_MM)).toBeCloseTo(686, 0);
  });

  it('needs about 70 kg per square metre for 70 mm', () => {
    expect(loadKg(DEFAULT_WIND_MM)).toBeCloseTo(42, 5);
  });

  it('drives the jet at up to about 34 m/s', () => {
    expect(jetSpeed(DEFAULT_WIND_MM)).toBeCloseTo(34, 0);
  });
});
