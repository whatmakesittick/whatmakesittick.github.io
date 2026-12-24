import { describe, expect, it } from 'vitest';
import {
  FUSE,
  LAUNCH_SPEED,
  NEAR_TOP_SPEED,
  TOP_AT,
  TOP_HEIGHT,
  TUBE_CLEAR_AT,
  TUBE_EXIT_AT,
  burstOutcome,
  climbSpeedAt,
  heightAt,
  tubeTravel,
} from './flight';
import { TRAVEL_AFTER, TRAVEL_IN_TUBE } from './geometry';

const TINY = 1e-6;
const STEP_S = 0.001;

describe('the climb', () => {
  it('tops out about 190 m up, inside three to six seconds', () => {
    expect(TOP_HEIGHT).toBeCloseTo(190, 0);
    expect(heightAt(TOP_AT)).toBeCloseTo(TOP_HEIGHT, 6);
    expect(TOP_AT).toBeGreaterThan(3);
    expect(TOP_AT).toBeLessThan(6);
  });

  it('bursts by default with the shell all but at rest', () => {
    expect(Math.abs(climbSpeedAt(FUSE.default))).toBeLessThan(1);
    expect(heightAt(FUSE.default)).toBeCloseTo(TOP_HEIGHT, 1);
  });

  it('leaves the tube at the launch speed without a jump', () => {
    expect(climbSpeedAt(TUBE_EXIT_AT)).toBeCloseTo(LAUNCH_SPEED, 6);
    expect(climbSpeedAt(TUBE_EXIT_AT + TINY)).toBeCloseTo(LAUNCH_SPEED, 2);
    expect(heightAt(TUBE_EXIT_AT + TINY)).toBeCloseTo(0, 2);
    expect(tubeTravel(0)).toBe(0);
    expect(tubeTravel(TUBE_EXIT_AT)).toBeCloseTo(TRAVEL_IN_TUBE, 6);
    expect(tubeTravel(FUSE.max)).toBeCloseTo(TRAVEL_IN_TUBE + TRAVEL_AFTER, 6);
  });

  it('moves at the speed it reports', () => {
    for (let at = TUBE_CLEAR_AT + STEP_S; at < FUSE.max; at += 0.1) {
      const measured = (heightAt(at + STEP_S) - heightAt(at - STEP_S)) / (2 * STEP_S);
      expect(measured).toBeCloseTo(climbSpeedAt(at), 2);
    }
  });

  it('judges a burst the same way before and after the top', () => {
    const late = FUSE.max - TOP_AT;
    expect(burstOutcome(FUSE.min)).toBe('early');
    expect(burstOutcome(FUSE.default)).toBe('near');
    expect(burstOutcome(FUSE.max)).toBe('late');
    [0.5, 0.9, 1.2, 2, late].forEach((gap) => {
      const before = burstOutcome(TOP_AT - gap) === 'near';
      const after = burstOutcome(TOP_AT + gap) === 'near';
      expect(before).toBe(after);
    });
    expect(climbSpeedAt(FUSE.max)).toBeLessThan(-NEAR_TOP_SPEED);
  });
});
