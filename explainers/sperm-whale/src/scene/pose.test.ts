import { describe, expect, it } from 'vitest';
import { diveAt } from '../model/dive';
import { STROKE_PERIOD_S } from '../model/motion';
import { REST_SINK_M } from '../model/layout';
import { advanceClocks, restingClocks, strokeInputs, whalePose } from './pose';

describe('whale pose', () => {
  it('rests deterministically for the same scrubber position', () => {
    expect(restingClocks(640)).toEqual(restingClocks(640));
    expect(restingClocks(640).boutSeconds).toBe(0);
  });

  it('advances the stroke at its own pace, not the time-lapse', () => {
    const next = advanceClocks(
      { strokeCycles: 0, boutSeconds: 0 },
      STROKE_PERIOD_S,
      STROKE_PERIOD_S,
    );
    expect(next.strokeCycles).toBeCloseTo(1);
    expect(next.boutSeconds).toBeCloseTo(STROKE_PERIOD_S);
  });

  it('wraps the stroke phase into 0 to 1', () => {
    const dive = diveAt(640);
    const { phase } = strokeInputs({ strokeCycles: 7.25, boutSeconds: 0 }, dive);
    expect(phase).toBeCloseTo(0.25);
  });

  it('strokes in the descent and not at the surface', () => {
    expect(strokeInputs(restingClocks(300), diveAt(300)).amplitude).toBeGreaterThan(0.9);
    expect(strokeInputs(restingClocks(50), diveAt(50)).amplitude).toBe(0);
  });

  it('places the whale below the surface by its depth', () => {
    const dive = diveAt(300);
    const pose = whalePose(dive, restingClocks(300));
    expect(pose.position[1]).toBeCloseTo(-dive.depthM - REST_SINK_M);
    expect(pose.pitch).toBeLessThan(0);
    expect(pose.position[0]).toBe(dive.x);
  });

  it('shows a still, equal frame for equal inputs', () => {
    const dive = diveAt(300);
    expect(whalePose(dive, restingClocks(300))).toEqual(whalePose(dive, restingClocks(300)));
  });
});
