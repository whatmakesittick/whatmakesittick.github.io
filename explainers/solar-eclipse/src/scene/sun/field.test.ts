import { describe, expect, it } from 'vitest';
import { FULL_TURN, toRadians } from '@core/math';
import { FIELDS, NEUTRAL_LINES, fieldUniforms, fluxOnSource } from './field';

const EQUATOR_BELT = toRadians(60);
const QUARTER_TURN = Math.PI / 2;

describe('the magnetic field of the corona', () => {
  it('has one highest and one lowest line where a streamer stands', () => {
    FIELDS.forEach((waves, index) => {
      const [top, low] = NEUTRAL_LINES[index];
      for (let angle = 0; angle < FULL_TURN; angle += 0.05) {
        const flux = fluxOnSource(waves, angle);
        expect(flux).toBeLessThanOrEqual(top.flux + 1e-9);
        expect(flux).toBeGreaterThanOrEqual(low.flux - 1e-9);
      }
    });
  });

  it('keeps every streamer nearer to the equator than to a pole', () => {
    NEUTRAL_LINES.flat().forEach(({ angle }) => {
      const latitude = Math.abs(QUARTER_TURN - (angle % Math.PI));
      expect(latitude).toBeLessThan(EQUATOR_BELT);
    });
  });

  it('hands the shader as many waves and lines as it reads', () => {
    const { uWaves, uNeutral } = fieldUniforms();
    expect(uWaves.value).toHaveLength(FIELDS.flat().length);
    expect(uNeutral.value).toHaveLength(NEUTRAL_LINES.flat().length);
    expect(new Set(FIELDS.map((waves) => waves.length)).size).toBe(1);
  });
});
