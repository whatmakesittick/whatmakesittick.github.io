import { describe, expect, it } from 'vitest';
import { Euler, Vector3 } from 'three';
import { toRadians } from '@core/math';
import { CHASES, CHASE_ROLL_DEG } from '../../../model/chases';
import { diveAt } from '../../../model/dive';
import { REST_SINK_M } from '../../../model/layout';
import { MOMENT_SECONDS, MOMENTS } from '../../../model/moments';
import { CYCLE_UNITS } from '../../../model/playback';
import { SHARE_FROM_SNOUT, bodyX } from '../../../model/scale';
import { CYCLE_S, PHASE_SECONDS, unitsAtSeconds } from '../../../model/timeMap';
import { GROUP_BLOWS } from '../../constants';
import { EULER_ORDER } from '../../pose';
import {
  archAt,
  calfLookAt,
  flipperAt,
  groupBlowAt,
  jawAt,
  playingGulp,
  restAt,
  restingGulp,
} from './choreography';

const DESCENT_START_S = PHASE_SECONDS.descend.start;
const FINE_STEP_S = 0.05;
const MAX_STEP_CHANGE = 0.02;

function largestJump(curve: (seconds: number) => number, from: number, to: number): number {
  let largest = 0;
  for (let seconds = from; seconds < to; seconds += FINE_STEP_S) {
    largest = Math.max(largest, Math.abs(curve(seconds + FINE_STEP_S) - curve(seconds)));
  }
  return largest;
}

function rigidFlukeHeight(seconds: number): number {
  const dive = diveAt(unitsAtSeconds(seconds));
  const fluke = new Vector3(bodyX(SHARE_FROM_SNOUT.flukes), 0, 0);
  fluke.applyEuler(new Euler(dive.rollRad, -dive.headingRad, dive.pitchRad, EULER_ORDER));
  return fluke.y - dive.depthM - REST_SINK_M;
}

describe('the fluke-up', () => {
  it('arches as she tips down and straightens once the flukes are in', () => {
    expect(archAt(DESCENT_START_S - 5)).toBe(0);
    expect(archAt(DESCENT_START_S + 10)).toBeCloseTo(1, 6);
    expect(archAt(DESCENT_START_S + 30)).toBe(0);
    expect(largestJump(archAt, DESCENT_START_S - 5, DESCENT_START_S + 30)).toBeLessThan(
      MAX_STEP_CHANGE,
    );
  });

  it('holds the arch while the flukes stand out of the water at the fluke-up moment', () => {
    expect(rigidFlukeHeight(MOMENT_SECONDS.flukeUp)).toBeGreaterThan(1);
    expect(archAt(MOMENT_SECONDS.flukeUp)).toBeGreaterThan(0.9);
    expect(rigidFlukeHeight(DESCENT_START_S + 20)).toBeLessThan(0);
    expect(archAt(DESCENT_START_S + 20)).toBe(0);
    expect(MOMENTS.flukeUp).toBeGreaterThan(150);
  });
});

describe('resting at the surface', () => {
  it('rests through the breaths, eases out before the fluke-up and back in at the end', () => {
    expect(restAt(100)).toBe(1);
    expect(restAt(DESCENT_START_S - 25)).toBe(1);
    expect(restAt(DESCENT_START_S + 5)).toBe(0);
    expect(restAt(2000)).toBe(0);
    expect(restAt(CYCLE_S - 1e-6)).toBeCloseTo(restAt(0), 6);
    expect(largestJump(restAt, DESCENT_START_S - 30, DESCENT_START_S + 10)).toBeLessThan(
      MAX_STEP_CHANGE,
    );
  });
});

describe('the capture', () => {
  const chase = CHASES[3];

  it('snaps the jaw open in the last half second of the buzz and closes it over a second', () => {
    expect(jawAt(chase.buzzStartS + 1, restingGulp(chase.buzzStartS + 1))).toBe(0);
    expect(jawAt(chase.captureS - 1e-3, restingGulp(chase.captureS - 1e-3))).toBeGreaterThan(0.99);
    expect(jawAt(chase.captureS + 0.2, restingGulp(chase.captureS + 0.2))).toBe(1);
    expect(jawAt(chase.captureS + 2, restingGulp(chase.captureS + 2))).toBe(0);
  });

  it('starts the gulp on the display clock when playback crosses a capture', () => {
    const before = restingGulp(chase.captureS - 0.3);
    const after = playingGulp(before, chase.captureS + 0.4);
    expect(after).toEqual({ index: chase.index, ageS: 0 });
    expect(playingGulp(after, chase.captureS + 0.6)).toBe(after);
    const far = playingGulp(before, chase.captureS + 30);
    expect(far?.ageS).toBeCloseTo(30, 6);
  });

  it('spreads the flippers with the roll', () => {
    expect(flipperAt(2000, toRadians(CHASE_ROLL_DEG))).toBe(1);
    expect(flipperAt(300, 0)).toBe(0);
  });
});

describe('the family at the surface', () => {
  it('turns the calf toward her as she leaves and as she comes back, smoothly across the loop', () => {
    expect(calfLookAt(DESCENT_START_S + 20)).toBe(1);
    expect(calfLookAt(2000)).toBe(0);
    expect(calfLookAt(0)).toBeCloseTo(calfLookAt(CYCLE_S - 1e-6), 6);
    expect(largestJump(calfLookAt, 0, CYCLE_S - 1)).toBeLessThan(MAX_STEP_CHANGE);
  });

  it('blows on a fixed pattern that runs on across the loop cut', () => {
    const schedule = GROUP_BLOWS.calf;
    const start = schedule.offsetUnits + 2 * schedule.periodUnits;
    expect(groupBlowAt(start, schedule)?.progress).toBeCloseTo(0, 6);
    expect(groupBlowAt(start + schedule.lengthUnits + 1, schedule)).toBeNull();
    const end = groupBlowAt(CYCLE_UNITS - 1e-6, GROUP_BLOWS.babysitter);
    const wrapped = groupBlowAt(0, GROUP_BLOWS.babysitter);
    expect(end?.progress ?? -1).toBeCloseTo(wrapped?.progress ?? -1, 4);
  });
});
