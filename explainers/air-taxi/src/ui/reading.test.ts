import { beforeAll, describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import { CYCLE_SECONDS, MOMENTS, airborneShare, flightAt } from '../model';
import { formatMetres, formatRpm, formatTilt, roundRpm } from './format';
import {
  hasStopped,
  heaviestPropeller,
  propellerLoads,
  pushSplit,
  tipSpeedKmh,
  workingCount,
  workingRpm,
} from './reading';
import { TEST_LOCALE, initTestLocale } from './testing';

const { units } = TEST_LOCALE;
const CLIMB_S = 38;
const PAD_S = 16;
const ON_WING_S = 68;
const LEFT_TAIL = 4;

describe('air taxi reading helpers', () => {
  beforeAll(() => initTestLocale());

  it('names the ends of the tilt range and rounds the rpm to tens', () => {
    expect(formatTilt(89.6)).toBe(units.tiltUp);
    expect(formatTilt(0.4)).toBe(units.tiltForward);
    expect(formatTilt(45.4)).toBe('45°');
    expect(roundRpm(704)).toBe(700);
    expect(roundRpm(705)).toBe(710);
    expect(formatRpm(866)).toBe('870 rpm');
    expect(formatMetres(-0.2)).toBe('0 m');
  });

  it('turns rpm into blade tip speed', () => {
    expect(tipSpeedKmh(700)).toBeCloseTo(382.6, 1);
    expect(tipSpeedKmh(0)).toBe(0);
  });

  it('splits the push along the pod axis', () => {
    const { up, forward } = pushSplit(flightAt(CLIMB_S, 'allSix', 0));
    expect(up).toBeCloseTo(Math.sin(toRadians(60)), 2);
    expect(forward).toBeCloseTo(Math.cos(toRadians(60)), 2);
    expect(pushSplit(flightAt(ON_WING_S, 'allSix', 0))).toEqual({ up: 0, forward: 1 });
  });

  it('describes one propeller while the wing already carries the weight', () => {
    const reading = flightAt(57, 'allSix', 0);
    const { up, forward } = pushSplit(reading);
    expect(reading.forces.wing).toBeCloseTo(1, 2);
    expect(reading.tiltEffective).toBeGreaterThan(0);
    expect(up).toBeCloseTo(Math.sin(toRadians(reading.tiltEffective)), 6);
    expect(up ** 2 + forward ** 2).toBeCloseTo(1, 6);
  });

  it('averages only the working propellers', () => {
    const six = flightAt(PAD_S, 'allSix', 0);
    const four = flightAt(PAD_S, 'twoStopped', 0);
    expect(workingCount(six)).toBe(6);
    expect(workingCount(four)).toBe(4);
    expect(hasStopped(six)).toBe(false);
    expect(hasStopped(four)).toBe(true);
    expect(workingRpm(six)).toBeCloseTo(six.rpm[0], 1);
    expect(workingRpm(four)).toBeGreaterThan(workingRpm(six) * 1.2);
  });

  it('finds the heaviest propeller of the four and its load', () => {
    const four = flightAt(PAD_S, 'twoStopped', 0);
    const heaviest = heaviestPropeller(four, four.forces.propUp);
    expect(heaviest.index).toBe(LEFT_TAIL);
    expect(heaviest.load).toBeCloseTo(Math.max(...four.shares), 9);
    expect(heaviest.rpm).toBe(four.rpm[LEFT_TAIL]);
    const onWing = flightAt(ON_WING_S, 'twoStopped', 0);
    expect(heaviestPropeller(onWing, onWing.forces.propUp).load).toBe(0);
    const loads = propellerLoads(four, four.forces.propUp);
    expect(loads.reduce((sum, load) => sum + load, 0)).toBeCloseTo(1, 9);
  });

  it('leaves the weight on the deck until the propellers spin fast enough to lift it', () => {
    expect(airborneShare(0)).toBe(0);
    expect(airborneShare(MOMENTS.liftOff / 2)).toBeCloseTo(0.25, 2);
    expect(airborneShare(MOMENTS.liftOff)).toBe(1);
    expect(airborneShare(MOMENTS.touchdown)).toBe(1);
    expect(airborneShare(CYCLE_SECONDS)).toBeLessThan(0.05);
    expect(flightAt(0, 'allSix', 0).forces.propUp).toBe(0);
  });
});
