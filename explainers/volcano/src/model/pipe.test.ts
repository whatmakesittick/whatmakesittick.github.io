import { describe, expect, it } from 'vitest';
import { CUT_Z, VENTS } from './layout';
import { DEPTH_RANGE, PIPE, branchPoint, depthOf, pipePoint, pipeRadius, sliderOf } from './pipe';

const STEPS = Array.from({ length: DEPTH_RANGE.max + 1 }, (_, step) => step);

describe('pipe', () => {
  it('runs from the reservoir to the south vent on the cut face', () => {
    expect(pipePoint(0).map(Math.abs)).toEqual([0, 0, 0]);
    expect(pipePoint(PIPE.endM)).toEqual([PIPE.lean, -15, CUT_Z]);
    expect(pipePoint(PIPE.straightM)[0]).toBe(0);
  });

  it('leads the branch from the fork to the north vent', () => {
    const fork = pipePoint(PIPE.forkM);
    branchPoint(PIPE.forkM).forEach((at, axis) => expect(at).toBeCloseTo(fork[axis], 9));
    const [x, y, z] = branchPoint(0);
    expect([x, Math.abs(y), z]).toEqual(VENTS.north);
  });

  it('opens towards the mouth', () => {
    expect(pipeRadius(0)).toBeCloseTo(PIPE.mouthRadius, 9);
    expect(pipeRadius(PIPE.mouthM)).toBe(PIPE.radius);
  });

  it('gives the slider most of its room near the bubbles and reads back', () => {
    const depths = STEPS.map(depthOf);
    expect(depths[0]).toBe(PIPE.endM);
    expect(depths.at(-1)).toBe(0);
    expect(depths[70] - depths[30]).toBe(-100);
    depths.slice(1).forEach((depth, step) => expect(depth).toBeLessThan(depths[step]));
    STEPS.forEach((step) => expect(sliderOf(depths[step])).toBeCloseTo(step, 6));
  });
});
