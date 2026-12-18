import { describe, expect, it } from 'vitest';
import {
  CYCLE_SECONDS,
  daylightAt,
  mudAt,
  paceAt,
  ringCycleMinutes,
  CLIMB_DAYS,
  CLIMB_SECONDS,
  OVERHAUL_SPAN,
  advanceAt,
  distanceAt,
  headAngleAt,
  headRpmAt,
  phaseAt,
  realSecondsAt,
  releaseShareAt,
} from './timeline';

describe('timeline', () => {
  it('maps scrubber seconds to real time', () => {
    expect(realSecondsAt(30)).toBe(3000);
    expect(realSecondsAt(72)).toBe(5194);
    expect(CLIMB_DAYS).toBeCloseTo(430.7, 1);
    const atClimbEnd = 5194 + CLIMB_SECONDS;
    expect(realSecondsAt(110) - atClimbEnd).toBeCloseTo(49340, 3);
    expect(realSecondsAt(146) - realSecondsAt(110)).toBeCloseTo(9130, 3);
    expect(realSecondsAt(170) - realSecondsAt(146)).toBeCloseTo(27000, 3);
  });

  it('plays the key slide and the fall at real speed', () => {
    expect(realSecondsAt(71) - realSecondsAt(61)).toBeCloseTo(10, 6);
    expect(realSecondsAt(137) - realSecondsAt(127)).toBeCloseTo(10, 6);
  });

  it('brings the head to the portal', () => {
    const marks: [number, number][] = [
      [0, 6000],
      [30, 5998],
      [96, 20],
      [101, 10],
      [105, 1.52],
      [110, 1.52],
      [113, 1.32],
      [118, 1.02],
      [123, 0.82],
      [127, 0.8],
      [137, 0.8],
      [146, 0],
      [170, -15.8],
    ];
    for (const [s, d] of marks) expect(distanceAt(s)).toBeCloseTo(d, 3);
    for (let s = 0.25; s <= 170; s += 0.25)
      expect(distanceAt(s)).toBeLessThanOrEqual(distanceAt(s - 0.25) + 1e-9);
  });

  it('pauses for the overhaul and the face check', () => {
    expect(OVERHAUL_SPAN[0]).toBeCloseTo(87.2, 1);
    expect(OVERHAUL_SPAN[1]).toBeCloseTo(88.9, 1);
    expect(headRpmAt(88)).toBe(0);
    expect(headRpmAt(107)).toBe(0);
    expect(advanceAt(107)).toBe(0);
    expect(headRpmAt(120)).toBe(0.6);
  });

  it('gives the pace of the climb, the mud on the head and the daylight', () => {
    expect(paceAt(80)).toBe(13.8);
    expect(paceAt(88)).toBe(0);
    expect(paceAt(94)).toBe(20.4);
    expect(paceAt(100)).toBeNull();
    expect(ringCycleMinutes(40, 36.6)).toBeCloseTo(86.6, 1);
    expect(mudAt(96)).toBe(1);
    expect(mudAt(72)).toBeLessThan(mudAt(96));
    expect(daylightAt(96)).toBe(0);
    expect(daylightAt(110)).toBe(1);
  });

  it('stands still once the body is out', () => {
    expect(advanceAt(CYCLE_SECONDS)).toBe(0);
  });

  it('turns the head at its real rate on screen', () => {
    expect(headAngleAt(30)).toBeCloseTo(1.8 * 0.5 * 2 * Math.PI, 1);
    for (let s = 0.5; s <= 170; s += 0.5)
      expect(headAngleAt(s)).toBeGreaterThanOrEqual(headAngleAt(s - 0.5));
  });

  it('releases the face pressure in three steps from 10 m', () => {
    expect(releaseShareAt(100.9)).toBe(1);
    expect(releaseShareAt(102)).toBeCloseTo(2 / 3, 6);
    expect(releaseShareAt(105)).toBe(0);
    expect(phaseAt(105)).toBe('lastMetres');
  });
});
