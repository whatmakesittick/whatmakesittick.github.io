import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ORBIT, ORBIT_END_S, runAt } from '../model';
import { chaseTargetAt } from './follow';
import { chaseTargetOf } from './pose';

const FINE_STEP = 0.001;
const NEAR_EDGE = 0.1;
const MAX_STEP_M = 1;

function chaseAt(phase: number): Vector3 {
  return new Vector3(...chaseTargetAt(phase, runAt(phase).vehicle).position);
}

function largestStep(from: number, to: number): number {
  let largest = 0;
  for (let phase = from; phase < to; phase += FINE_STEP) {
    largest = Math.max(largest, chaseAt(phase).distanceTo(chaseAt(phase + FINE_STEP)));
  }
  return largest;
}

describe('chase target through the cut', () => {
  it('follows the vehicle centre in each run', () => {
    [10, 50, 90].forEach((phase) => {
      expect(chaseTargetAt(phase, runAt(phase).vehicle)).toEqual(
        chaseTargetOf(runAt(phase).vehicle),
      );
    });
  });

  it('moves without a jump from the hanging booster to the falling ship', () => {
    expect(largestStep(ORBIT.start - NEAR_EDGE, ORBIT.start + NEAR_EDGE)).toBeLessThan(MAX_STEP_M);
    expect(largestStep(ORBIT_END_S - NEAR_EDGE, ORBIT_END_S + NEAR_EDGE)).toBeLessThan(MAX_STEP_M);
  });

  it('blends the framed span from the booster to the ship', () => {
    const middle = (ORBIT.start + ORBIT_END_S) / 2;
    const span = chaseTargetAt(middle, runAt(middle).vehicle).span;
    expect(span).toBeGreaterThan(52.1);
    expect(span).toBeLessThan(72.3);
  });
});
