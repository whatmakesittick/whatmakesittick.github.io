import { describe, expect, it } from 'vitest';
import { DEPTH_RANGE, depthOf } from './pipe';
import { RIDE_S, RIDE_TOTAL_S, airMoment, pipeMoment } from './ride';
import { toMetres, toUnits } from './scale';

const FOUNTAIN_M = 395;
const STEP_S = 0.05;

function times(from: number, to: number): readonly number[] {
  return Array.from({ length: Math.round((to - from) / STEP_S) + 1 }, (_, i) => from + i * STEP_S);
}

describe('the ride up the pipe', () => {
  it('starts at the deepest place and ends at the vent', () => {
    expect(pipeMoment(0)).toMatchObject({ depthM: depthOf(DEPTH_RANGE.min), torn: 0 });
    const end = pipeMoment(RIDE_S.pipe);
    expect(end.depthM).toBeCloseTo(0, 6);
    expect(end.ahead).toBeCloseTo(0, 6);
    expect(end.torn).toBe(1);
    expect(pipeMoment(RIDE_TOTAL_S)).toEqual(end);
  });

  it('goes only upwards and faster and faster', () => {
    const moments = times(0, RIDE_S.pipe).map(pipeMoment);
    const steps = moments.slice(1).map(({ travel }, at) => travel - moments[at].travel);
    steps.slice(1).forEach((step, at) => expect(step).toBeGreaterThan(steps[at]));
    moments.slice(1).forEach(({ depthM, share }, at) => {
      expect(depthM).toBeLessThan(moments[at].depthM);
      expect(share).toBeGreaterThanOrEqual(moments[at].share);
    });
  });
});

describe('the ride through the air', () => {
  it('climbs over the top of the fountain and looks back down on it', () => {
    expect(airMoment(0, FOUNTAIN_M)).toMatchObject({ up: 0, aside: 0, pitchDeg: 87 });
    const top = airMoment(RIDE_S.pipe + RIDE_S.climb, FOUNTAIN_M);
    expect(toMetres(top.up)).toBeGreaterThan(FOUNTAIN_M);
    expect(top.aside).toBeGreaterThan(2);
    expect(top.pitchDeg).toBeLessThan(-45);
  });

  it('never jumps', () => {
    const moments = times(0, RIDE_TOTAL_S).map((seconds) => airMoment(seconds, FOUNTAIN_M));
    moments.slice(1).forEach(({ up, aside, pitchDeg }, at) => {
      expect(Math.abs(up - moments[at].up)).toBeLessThan(toUnits(12));
      expect(Math.abs(aside - moments[at].aside)).toBeLessThan(0.1);
      expect(Math.abs(pitchDeg - moments[at].pitchDeg)).toBeLessThan(5);
    });
  });
});
