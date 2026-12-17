import { describe, expect, it } from 'vitest';
import { MOMENT_IDS, PHASE_IDS } from '../ids';
import { MOMENTS, flightAt } from './flight';
import {
  CRUISE_END_S,
  CRUISE_START_S,
  CYCLE_SECONDS,
  PHASES,
  TOTAL_DISTANCE_M,
  clockAt,
  distanceAt,
  motionAt,
  phaseAt,
  segmentDistances,
  timeLapseAt,
} from './motion';
import { ROUTE_REAL_M } from './scale';

const STEP = 0.05;
const range = (from: number, to: number): number[] =>
  Array.from({ length: Math.round((to - from) / STEP) + 1 }, (_, i) => from + i * STEP);

describe('motion', () => {
  it('lays the phases end to end over the cycle in id order', () => {
    expect(PHASES.map(({ id }) => id)).toEqual([...PHASE_IDS]);
    PHASES.forEach((phase, i) => expect(phase.start).toBe(i === 0 ? 0 : PHASES[i - 1].end));
    expect(PHASES[PHASES.length - 1].end).toBe(CYCLE_SECONDS);
    expect(phaseAt(CYCLE_SECONDS)).toBe('landing');
    expect(phaseAt(50)).toBe('handover');
  });

  it('covers the 27 km straight line and lands at 10:00 on the clock', () => {
    expect(TOTAL_DISTANCE_M).toBeCloseTo(ROUTE_REAL_M, -1.5);
    expect(clockAt(MOMENTS.touchdown)).toBeCloseTo(600, 6);
    expect(clockAt(MOMENTS.liftOff)).toBe(0);
  });

  it('matches the NASA departure and approach distances', () => {
    const [departure, , , , approach] = segmentDistances();
    expect(Math.abs(departure - 887)).toBeLessThan(25);
    expect(Math.abs(approach - 1100)).toBeLessThan(25);
    [
      [16 + 22, 201],
      [16 + 34, 506],
      [16 + 42, 810],
    ].forEach(([phase, metres]) => expect(Math.abs(distanceAt(phase) - metres)).toBeLessThan(25));
  });

  it('never flies backwards', () => {
    let previous = 0;
    range(0, CYCLE_SECONDS).forEach((phase) => {
      expect(distanceAt(phase)).toBeGreaterThanOrEqual(previous - 1e-6);
      previous = distanceAt(phase);
    });
  });

  it('tilts forward only on departure and back only on return', () => {
    let previous = 90;
    range(16, 60).forEach((phase) => {
      expect(motionAt(phase).tilt).toBeLessThanOrEqual(previous + 1e-9);
      previous = motionAt(phase).tilt;
    });
    previous = 0;
    range(90, CYCLE_SECONDS).forEach((phase) => {
      expect(motionAt(phase).tilt).toBeGreaterThanOrEqual(previous - 1e-9);
      previous = motionAt(phase).tilt;
    });
  });

  it('only slows down on the approach', () => {
    let previous = Infinity;
    range(102, 159).forEach((phase) => {
      expect(motionAt(phase).knots).toBeLessThanOrEqual(previous + 1e-9);
      previous = motionAt(phase).knots;
    });
  });

  it('keeps the clock rate continuous at both ends of the time-lapse', () => {
    expect(timeLapseAt(CRUISE_START_S + 0.05)).toBeLessThan(1.1);
    expect(timeLapseAt(CRUISE_END_S - 0.05)).toBeLessThan(1.1);
    expect(timeLapseAt((CRUISE_START_S + CRUISE_END_S) / 2)).toBeCloseTo(56.25, 6);
    expect(clockAt(CRUISE_END_S)).toBeCloseTo(526, 6);
  });

  it('hits the measured checkpoints of the table', () => {
    const at50 = motionAt(50);
    expect(at50.knots).toBeCloseTo(61, 0);
    expect(at50.tilt).toBeCloseTo(33, 0);
    expect(motionAt(60).tilt).toBeCloseTo(0, 6);
    expect(motionAt(102).tilt).toBeCloseTo(52, 6);
    expect(motionAt(MOMENTS.touchdown).height).toBeCloseTo(0, 6);
  });

  it('places the computed moments where the model puts them', () => {
    const half = range(16, 60).find((phase) => flightAt(phase, 'allSix', 0).wingShare >= 0.5) ?? 0;
    expect(Math.abs(half - MOMENTS.halfOnWing)).toBeLessThanOrEqual(STEP);
    const slow = range(60, 74).find((phase) => motionAt(phase).rpm <= 300) ?? 0;
    expect(Math.abs(slow - MOMENTS.propsSlow)).toBeLessThanOrEqual(STEP);
    MOMENT_IDS.forEach((id) => expect(MOMENTS[id]).toBeLessThanOrEqual(CYCLE_SECONDS));
  });
});
