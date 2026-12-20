import { describe, expect, it } from 'vitest';
import { FOOTFALLS } from '../layout';
import { HEEL_STRIKES, STEP_SECONDS } from '../phases';
import { DOUBLE_SUPPORT_SECONDS, SWING_LIFT_M, footAt } from './feet';

const NEAR = 1e-9;
const HALF = 0.5;
const WALK_STRIKES = HEEL_STRIKES.slice(1);

describe('feet', () => {
  it('stands on every footfall right after it lands', () => {
    FOOTFALLS.filter(({ lands }) => lands >= 0).forEach(({ side, lands, ankle }) => {
      const foot = footAt(side, lands);
      expect(foot.planted).toBe(true);
      expect(foot.ankle).toEqual(ankle);
    });
  });

  it('keeps both feet down for the double support after each walking strike', () => {
    WALK_STRIKES.forEach(({ lands }) => {
      const during = lands + DOUBLE_SUPPORT_SECONDS * HALF;
      expect(footAt('right', during).planted).toBe(true);
      expect(footAt('left', during).planted).toBe(true);
      const after = lands + DOUBLE_SUPPORT_SECONDS + NEAR;
      const swinging = [footAt('right', after), footAt('left', after)].filter((f) => !f.planted);
      expect(swinging).toHaveLength(1);
    });
  });

  it('lifts the swing foot 5 cm at mid swing', () => {
    const lands = HEEL_STRIKES[2].lands;
    const lifts = lands - (STEP_SECONDS - DOUBLE_SUPPORT_SECONDS);
    const foot = footAt('right', (lifts + lands) * HALF);
    expect(foot.planted).toBe(false);
    expect(foot.ankle[1] - FOOTFALLS[0].ankle[1]).toBeCloseTo(SWING_LIFT_M, 9);
  });

  it('closes the right foot beside the left and steps both back', () => {
    const last = FOOTFALLS[FOOTFALLS.length - 1];
    expect(footAt('left', last.lands).ankle).toEqual(last.ankle);
    expect(footAt('right', last.lands).ankle[2]).toBe(last.ankle[2]);
  });
});
