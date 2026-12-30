import { describe, expect, it } from 'vitest';
import { FLIGHT, KEPT } from './clock';
import {
  CORE_BURN_T,
  boosterLeft,
  boosterThrottle,
  coreBurnt,
  coreFlow,
  hollowRadius,
  thrustReading,
} from './engines';
import { FULL_MASS } from './mass';
import { BOOSTER } from './scale';

const THRUST: readonly (readonly [seconds: number, boostersKn: number, percent: number])[] = [
  [0, 29_358, 80],
  [126, 994, 12],
];

const PERCENT = [
  [71, 74],
  [90, 76],
] as const;

const TONNES_LEFT = [
  [0, 1254],
  [30, 885],
  [60, 553],
  [90, 244],
  [126, 1],
] as const;

describe('engines', () => {
  it('gives the thrust and the share of the boosters', () => {
    THRUST.forEach(([seconds, boostersKn, percent]) => {
      const reading = thrustReading(seconds, FLIGHT);
      expect(Math.abs(reading.boostersKn - boostersKn)).toBeLessThan(2);
      expect(Math.round(reading.share * 100)).toBe(percent);
    });
    PERCENT.forEach(([seconds, percent]) =>
      expect(Math.round(thrustReading(seconds, FLIGHT).share * 100)).toBe(percent),
    );
  });

  it('burns the boosters down', () => {
    TONNES_LEFT.forEach(([seconds, tonnes]) =>
      expect(Math.round(FULL_MASS.boosterFuel * boosterLeft(seconds))).toBe(tonnes),
    );
    expect(boosterThrottle(-1)).toBe(0);
    expect(boosterThrottle(0)).toBe(1);
    expect(boosterThrottle(129)).toBe(0);
  });

  it('widens the hollow until the propellant is gone', () => {
    expect(hollowRadius(0)).toBeCloseTo(BOOSTER.hollowRadius, 9);
    expect(hollowRadius(60)).toBeGreaterThan(hollowRadius(30));
    expect(hollowRadius(129)).toBeCloseTo(BOOSTER.propellantRadius, 9);
  });

  it('empties the core tanks by the cutoff', () => {
    expect(coreFlow(-1)).toBe(0);
    expect(coreFlow(127)).toBeLessThan(coreFlow(100));
    expect(coreFlow(483)).toBe(0);
    expect(coreBurnt(0)).toBe(0);
    expect(coreBurnt(482)).toBeCloseTo(CORE_BURN_T, 6);
  });

  it('has no thrust before liftoff and after the cutoff', () => {
    [-60, 483].forEach((seconds) => {
      const { boostersKn, coreKn, share } = thrustReading(seconds, KEPT);
      expect([boostersKn, coreKn, share]).toEqual([0, 0, 0]);
    });
  });
});
