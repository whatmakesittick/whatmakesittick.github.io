import { describe, expect, it } from 'vitest';
import { toDegrees } from '@core/math';
import { ROCK_PITCH_DEG, STROKE_PERIOD_S, rockingAt } from './motion';

describe('stroke motion', () => {
  it('beats about every 5 seconds', () => {
    expect(STROKE_PERIOD_S).toBeGreaterThan(4.3);
    expect(STROKE_PERIOD_S).toBeLessThan(7.3);
  });

  it('peaks nose up at the start of the stroke and nose down half a stroke later', () => {
    expect(toDegrees(rockingAt(0, 1).pitchRad)).toBeCloseTo(ROCK_PITCH_DEG, 6);
    expect(toDegrees(rockingAt(0.5, 1).pitchRad)).toBeCloseTo(-ROCK_PITCH_DEG, 6);
  });

  it('rocks about 10 degrees peak to peak', () => {
    expect(ROCK_PITCH_DEG * 2).toBeGreaterThanOrEqual(8);
    expect(ROCK_PITCH_DEG * 2).toBeLessThanOrEqual(10);
  });

  it('heaves before the nose-up peak and pulses forward twice a stroke', () => {
    const peak = Array.from({ length: 360 }, (_, k) => k / 360).reduce((best, phase) =>
      rockingAt(phase, 1).heaveM > rockingAt(best, 1).heaveM ? phase : best,
    );
    expect(peak).toBeGreaterThan(0.7);
    expect(rockingAt(0.25, 1).surgeM).toBeCloseTo(-rockingAt(0, 1).surgeM, 6);
    expect(rockingAt(0.5, 1).surgeM).toBeCloseTo(rockingAt(0, 1).surgeM, 6);
  });

  it('does not rock with no amplitude', () => {
    const rocking = rockingAt(0.3, 0);
    expect(Math.abs(rocking.pitchRad) + Math.abs(rocking.heaveM) + Math.abs(rocking.surgeM)).toBe(
      0,
    );
  });
});
