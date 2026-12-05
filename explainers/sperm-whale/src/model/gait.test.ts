import { describe, expect, it } from 'vitest';
import { CHASES } from './chases';
import {
  ASCENT_GLIDE_SHARE,
  DESCENT_GLIDE_SHARE,
  boutLengthS,
  gaitAt,
  glideEnvelope,
} from './gait';
import { PHASE_SECONDS } from './timeMap';

describe('gait', () => {
  it('rests at the surface', () => {
    expect(gaitAt(100)).toMatchObject({ amplitude: 0, glideShare: 1 });
  });

  it('strokes steadily going down with almost no gliding', () => {
    const gait = gaitAt(PHASE_SECONDS.descend.start + 200);
    expect(gait.amplitude).toBe(1);
    expect(gait.glideShare).toBe(DESCENT_GLIDE_SHARE);
    expect(gait.glideShare).toBeLessThan(0.06);
  });

  it('glides about 4 in 10 of the way up', () => {
    const gait = gaitAt(PHASE_SECONDS.ascend.start + 200);
    expect(gait.glideShare).toBe(ASCENT_GLIDE_SHARE);
    expect(gait.glideShare).toBeGreaterThan(0.37);
    expect(gait.glideShare).toBeLessThan(0.39);
  });

  it('beats harder and faster in a burst than in the slow hunt', () => {
    const slow = gaitAt(PHASE_SECONDS.hunt.start + 5);
    const burst = gaitAt(CHASES[1].buzzStartS + 1);
    expect(burst.amplitude).toBeGreaterThan(slow.amplitude);
    expect(burst.periodS).toBeLessThan(slow.periodS);
    expect(burst.glideShare).toBeLessThan(slow.glideShare);
  });

  it('changes gradually across phase borders', () => {
    [PHASE_SECONDS.descend.start, PHASE_SECONDS.hunt.start, PHASE_SECONDS.ascend.start].forEach(
      (border) => {
        const before = gaitAt(border - 1e-6);
        const after = gaitAt(border + 1e-6);
        expect(after.amplitude).toBeCloseTo(before.amplitude, 4);
        expect(after.glideShare).toBeCloseTo(before.glideShare, 4);
      },
    );
  });

  it('closes the loop at the surface', () => {
    expect(gaitAt(3240 - 1e-6).amplitude).toBeCloseTo(gaitAt(0).amplitude, 4);
  });

  it('spends the glide share of a bout gliding', () => {
    const length = boutLengthS(ASCENT_GLIDE_SHARE);
    let gliding = 0;
    const steps = 4000;
    for (let k = 0; k < steps; k += 1) {
      if (glideEnvelope((k / steps) * length, ASCENT_GLIDE_SHARE) < 0.5) gliding += 1;
    }
    expect(gliding / steps).toBeGreaterThan(ASCENT_GLIDE_SHARE - 0.08);
    expect(gliding / steps).toBeLessThan(ASCENT_GLIDE_SHARE + 0.02);
  });

  it('never glides with no glide share and never strokes at rest', () => {
    expect(glideEnvelope(12.3, 0)).toBe(1);
    expect(glideEnvelope(12.3, 1)).toBe(0);
  });

  it('starts every bout stroking', () => {
    expect(glideEnvelope(0, ASCENT_GLIDE_SHARE)).toBe(1);
  });
});
