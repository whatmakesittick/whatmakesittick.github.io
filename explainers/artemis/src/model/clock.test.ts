import { describe, expect, it } from 'vitest';
import { MOMENT_IDS, PRESET_IDS } from '../ids';
import {
  BURN_RANGE,
  CYCLE,
  DESCENT_RANGE,
  FALL_PACE,
  FILL_RANGE,
  FLIGHT,
  KEPT,
  OPENING_UNIT,
  REST_UNITS,
  aimedRun,
  burnUnit,
  descentUnit,
  fillUnit,
  momentUnit,
  nodesOf,
  phaseAt,
  phasesOf,
  rateAt,
  runOf,
  secondsAt,
  unitAt,
} from './clock';
import { MOMENTS } from './moments';
import { REAL_PASS } from './moonPath';

const RUNS = [FLIGHT, KEPT, aimedRun(1545), aimedRun(11_545)];
const UNITS = Array.from({ length: 1001 }, (_, index) => index / 10);

describe('clock', () => {
  it('runs forwards from 0 to 100 in every run', () => {
    RUNS.forEach((run) => {
      const nodes = nodesOf(run);
      expect(nodes[0][0]).toBe(0);
      expect(nodes[nodes.length - 1][0]).toBe(CYCLE);
      nodes.slice(1).forEach(([unit, seconds], index) => {
        expect(unit).toBeGreaterThan(nodes[index][0]);
        expect(seconds).toBeGreaterThan(nodes[index][1]);
      });
    });
  });

  it('turns seconds back into the same unit', () => {
    RUNS.forEach((run) =>
      UNITS.forEach((unit) => expect(unitAt(secondsAt(unit, run), run)).toBeCloseTo(unit, 5)),
    );
  });

  it('shares the climb between the runs', () => {
    [0, 12, 30, 45].forEach((unit) =>
      RUNS.forEach((run) => expect(secondsAt(unit, run)).toBe(secondsAt(unit, FLIGHT))),
    );
    expect(secondsAt(CYCLE, KEPT)).toBe(614);
  });

  it('puts the moments of the flight at their units', () => {
    const units = MOMENT_IDS.map(momentUnit);
    expect(units).toEqual(units.toSorted((a, b) => a - b));
    expect(momentUnit('liftoff')).toBe(12);
    expect(momentUnit('boosters')).toBe(30);
    expect(momentUnit('tower')).toBeCloseTo(37.75, 2);
    expect(momentUnit('upper')).toBeCloseTo(56.14, 2);
    expect(momentUnit('closest')).toBeCloseTo(72, 2);
    expect(momentUnit('cover')).toBeCloseTo(92.95, 1);
    expect(momentUnit('splash')).toBe(99);
  });

  it('covers every unit with one phase', () => {
    RUNS.forEach((run) => {
      const spans = phasesOf(run);
      expect(spans[0].start).toBe(0);
      expect(spans[spans.length - 1].end).toBe(CYCLE);
      spans.slice(1).forEach(({ start }, index) => expect(start).toBe(spans[index].end));
      spans.forEach(({ id, start }) => expect(phaseAt(start, run)).toBe(id));
      expect(phaseAt(CYCLE, run)).toBe(spans[spans.length - 1].id);
    });
  });

  it('picks the run from the controls', () => {
    expect(runOf({ staging: 'keep', pass: 1545 })).toBe(KEPT);
    expect(runOf({ staging: 'drop', pass: REAL_PASS })).toBe(FLIGHT);
    expect(runOf({ staging: 'drop', pass: 2045 })).toEqual(aimedRun(2045));
  });

  it('plays the fall faster and nothing else', () => {
    expect(rateAt(1, 60, KEPT)).toBe(FALL_PACE);
    expect(rateAt(1, 60, FLIGHT)).toBe(1);
    expect(rateAt(2, 20, KEPT)).toBe(2);
  });

  it('opens with ten seconds that end after liftoff', () => {
    expect(phaseAt(OPENING_UNIT, FLIGHT)).toBe('fuel');
    expect(phaseAt(OPENING_UNIT + 10, FLIGHT)).toBe('boost');
    PRESET_IDS.forEach((id) => expect(REST_UNITS[id]).toBeLessThan(CYCLE));
  });

  it('lets the sliders reach the ends of their part of the flight', () => {
    expect(secondsAt(fillUnit(FILL_RANGE.min), FLIGHT)).toBeCloseTo(MOMENTS.filling, 6);
    expect(secondsAt(fillUnit(FILL_RANGE.max), FLIGHT)).toBeCloseTo(MOMENTS.full, 6);
    expect(burnUnit(BURN_RANGE.min)).toBe(momentUnit('liftoff'));
    expect(secondsAt(burnUnit(71), FLIGHT)).toBeCloseTo(71, 6);
    expect(descentUnit(DESCENT_RANGE.min)).toBeCloseTo(momentUnit('air'), 6);
    expect(descentUnit(DESCENT_RANGE.max)).toBeCloseTo(momentUnit('splash'), 6);
  });
});
