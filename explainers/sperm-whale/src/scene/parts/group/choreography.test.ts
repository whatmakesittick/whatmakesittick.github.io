import { describe, expect, it } from 'vitest';
import { Euler, Vector3 } from 'three';
import { toRadians } from '@core/math';
import { CHASES, CHASE_ROLL_DEG, buzzDistanceM } from '../../../model/chases';
import { BLOW_DURATION_S, BLOW_INTERVAL_S, blowAt, blowTimes, diveAt } from '../../../model/dive';
import { REST_SINK_M } from '../../../model/layout';
import { MOMENT_SECONDS, MOMENTS } from '../../../model/moments';
import { CYCLE_UNITS } from '../../../model/playback';
import { SHARE_FROM_SNOUT, bodyX } from '../../../model/scale';
import { CYCLE_S, PHASE_SECONDS, unitsAtSeconds } from '../../../model/timeMap';
import { BREATH, FLUKE_UP, GROUP_BLOWS, JAW } from '../../constants';
import { EULER_ORDER } from '../../pose';
import {
  advanceAge,
  archAt,
  breathLiftAt,
  calfLookAt,
  flipperAt,
  groupBlowAt,
  gulping,
  heldSquidM,
  jawAt,
  playingBlow,
  playingGulp,
  restAt,
  restingBlow,
  restingGulp,
  shownBlow,
} from './choreography';

const DESCENT_START_S = PHASE_SECONDS.descend.start;
const FINE_STEP_S = 0.05;
const MAX_STEP_CHANGE = 0.02;
const MAX_LIFT_STEP_M = 0.04;
const FRAME_S = 1 / 60;
const FAST_DIVE_PER_SCREEN_S = 56;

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
    expect(rigidFlukeHeight(DESCENT_START_S + FLUKE_UP.archFallS[0])).toBeLessThan(0);
    expect(archAt(DESCENT_START_S + FLUKE_UP.archFallS[1])).toBe(0);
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

  function secondsAtDistance(distanceM: number): number {
    let seconds = chase.buzzStartS;
    while (buzzDistanceM(chase, seconds) > distanceM) seconds += 1e-3;
    return seconds;
  }

  it('opens the jaw as the squid closes in and shuts it soon after the catch', () => {
    expect(jawAt(restingGulp(secondsAtDistance(5)))).toBe(0);
    const partOpen = jawAt(restingGulp(secondsAtDistance(2)));
    expect(partOpen).toBeGreaterThan(0.2);
    expect(partOpen).toBeLessThan(0.8);
    expect(jawAt(restingGulp(secondsAtDistance(0.5)))).toBeCloseTo(1, 2);
    expect(jawAt(restingGulp(chase.captureS + 0.2))).toBe(1);
    expect(jawAt(restingGulp(chase.captureS + 2))).toBe(0);
  });

  it('keeps the paused squid where the chase puts it, then takes it in before the jaw shuts', () => {
    expect(heldSquidM(restingGulp(secondsAtDistance(5)))).toBeNull();
    expect(heldSquidM(restingGulp(secondsAtDistance(2)))).toBeCloseTo(2, 2);
    expect(heldSquidM(restingGulp(chase.captureS + 0.1))).toBeLessThan(0);
    expect(heldSquidM(restingGulp(chase.captureS + JAW.wideS + 0.01))).toBeNull();
  });

  it('plays one catch over about two and a half seconds on screen at any speed', () => {
    const start = secondsAtDistance(2.9);
    let gulp = playingGulp(restingGulp(secondsAtDistance(4)), start);
    expect(gulp).toEqual({ index: chase.index, ageS: -JAW.openS });
    let screenS = 0;
    while (gulp?.index === chase.index && gulping(gulp)) {
      screenS += FRAME_S;
      gulp = playingGulp(advanceAge(gulp, FRAME_S), start + FAST_DIVE_PER_SCREEN_S * screenS);
    }
    expect(screenS).toBeGreaterThan(2.3);
    expect(screenS).toBeLessThan(2.7);
  });

  it('does not restart a catch that playback crossed long ago', () => {
    const before = restingGulp(secondsAtDistance(5));
    const far = playingGulp(before, chase.captureS + 30);
    expect(far?.ageS).toBeCloseTo(30, 6);
  });

  it('spreads the flippers with the roll', () => {
    expect(flipperAt(2000, toRadians(CHASE_ROLL_DEG))).toBe(1);
    expect(flipperAt(300, 0)).toBe(0);
  });
});

describe('the breaths at the surface', () => {
  const first = blowTimes()[3];

  it('lifts her a little for each breath and lets her settle between them', () => {
    expect(breathLiftAt(blowAt(first + 1))).toBeCloseTo(BREATH.liftM, 6);
    expect(breathLiftAt(blowAt(first + BLOW_DURATION_S + 1))).toBe(0);
    expect(largestJump((s) => breathLiftAt(blowAt(s)), first - 1, first + 6)).toBeLessThan(
      MAX_LIFT_STEP_M,
    );
  });

  it('plays a whole breath on the display clock before it takes the next one', () => {
    const playing = playingBlow(null, blowAt(first + 1));
    expect(playing).toEqual({ index: 3, ageS: 0 });
    const later = { index: 3, ageS: BLOW_DURATION_S / 2 };
    expect(playingBlow(later, blowAt(first + BLOW_INTERVAL_S + 1))).toBe(later);
    const done = { index: 3, ageS: BLOW_DURATION_S };
    expect(playingBlow(done, blowAt(first + BLOW_INTERVAL_S + 1))?.index).toBe(4);
    expect(shownBlow(done)).toBeNull();
    expect(shownBlow(restingBlow(blowAt(first + 1)))?.progress).toBeCloseTo(1 / BLOW_DURATION_S);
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
