import { describe, expect, it } from 'vitest';
import { MOMENT_IDS, PHASE_IDS } from '../ids';
import type { FitKey } from './phases';
import {
  CLOSING_STEP,
  CYCLE_SECONDS,
  FIT_KEYS,
  HEEL_STRIKES,
  MOMENTS,
  PHASES,
  STEP_COUNT,
  STEP_LENGTH_M,
  STEP_SECONDS,
  phaseAt,
} from './phases';

const CLEAN_SEQUENCE: readonly FitKey[] = [
  'settleStart',
  'crouched',
  'reachStart',
  'liftSlip',
  'prePin',
  'upperSeated',
  'rodSeated',
  'pressed',
  'fingersOpen',
  'withdrawn',
  'risen',
  'backStepRight',
  'backStepLeft',
  'stood',
  'flexStart',
  'flexPeak',
  'flexEnd',
  'headLiftStart',
  'headUp',
  'lightOn',
];

const MISS_SEQUENCE: readonly FitKey[] = [
  'prePin',
  'bump',
  'backedOut',
  'missUpperSeated',
  'missRodSeated',
  'pressed',
];

const WALK_SPEED_MPS = 0.57;
const SPEED_TOLERANCE = 0.005;

function nonDecreasing(values: readonly number[]): boolean {
  return values.every((value, i) => i === 0 || value >= values[i - 1]);
}

describe('phases', () => {
  it('lays the phases end to end over the cycle in id order', () => {
    expect(PHASES.map(({ id }) => id)).toEqual([...PHASE_IDS]);
    PHASES.forEach((phase, i) => expect(phase.start).toBe(i === 0 ? 0 : PHASES[i - 1].end));
    expect(PHASES[PHASES.length - 1].end).toBe(CYCLE_SECONDS);
  });

  it('finds the phase of any second', () => {
    expect(phaseAt(0)).toBe('walk');
    expect(phaseAt(9.79)).toBe('walk');
    expect(phaseAt(9.8)).toBe('settle');
    expect(phaseAt(14)).toBe('seat');
    expect(phaseAt(CYCLE_SECONDS)).toBe('wake');
  });

  it('strikes fourteen heels 0.7 s apart, right first, the last left at 9.1 s', () => {
    expect(HEEL_STRIKES).toHaveLength(STEP_COUNT);
    HEEL_STRIKES.forEach(({ side, lands }, i) => {
      expect(side).toBe(i % 2 === 0 ? 'right' : 'left');
      expect(lands).toBeCloseTo(i * STEP_SECONDS, 9);
    });
    expect(HEEL_STRIKES[HEEL_STRIKES.length - 1]).toEqual({ side: 'left', lands: 9.1 });
    expect(CLOSING_STEP.lands).toBeGreaterThan(MOMENTS.lastStep);
    expect(CLOSING_STEP.lands).toBeLessThan(FIT_KEYS.settleStart);
  });

  it('walks at 0.57 m/s', () => {
    expect(Math.abs(STEP_LENGTH_M / STEP_SECONDS - WALK_SPEED_MPS)).toBeLessThan(SPEED_TOLERANCE);
  });

  it('keeps moments and fit keys inside the cycle and in order', () => {
    MOMENT_IDS.forEach((id) => {
      expect(MOMENTS[id]).toBeGreaterThanOrEqual(0);
      expect(MOMENTS[id]).toBeLessThanOrEqual(CYCLE_SECONDS);
    });
    expect(nonDecreasing(MOMENT_IDS.map((id) => MOMENTS[id]))).toBe(true);
    Object.values(FIT_KEYS).forEach((seconds) => {
      expect(seconds).toBeGreaterThan(0);
      expect(seconds).toBeLessThan(CYCLE_SECONDS);
    });
    expect(nonDecreasing(CLEAN_SEQUENCE.map((key) => FIT_KEYS[key]))).toBe(true);
    expect(nonDecreasing(MISS_SEQUENCE.map((key) => FIT_KEYS[key]))).toBe(true);
  });

  it('names the moments of the spec', () => {
    expect(MOMENTS).toEqual({
      firstStep: 0,
      lastStep: 9.1,
      crouched: 11.2,
      upperSeated: 14.2,
      rodSeated: 15.6,
      kneeFlex: 22.25,
      awake: 26.6,
    });
  });
});
