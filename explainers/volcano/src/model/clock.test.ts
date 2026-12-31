import { describe, expect, it } from 'vitest';
import { MOMENT_IDS, PHASE_IDS, PRESET_IDS } from '../ids';
import {
  CYCLE,
  HAWAII_OFFSET_MINUTES,
  MOMENTS,
  PAUSE_START,
  PHASE_SPANS,
  REST_UNITS,
  SCRUBBER,
  START_UTC_MS,
  WATCHES,
  isFountaining,
  isPauseOver,
  lightMinutesAt,
  minutesAt,
  minutesOfDay,
  pauseDay,
  phaseAt,
  unitAt,
  unitOf,
} from './clock';

const UNITS = Array.from({ length: CYCLE * 10 + 1 }, (_, index) => index / 10);
const MS_PER_MINUTE = 60_000;

function hawaii(minutes: number): string {
  const at = START_UTC_MS + (minutes + HAWAII_OFFSET_MINUTES) * MS_PER_MINUTE;
  return new Date(at).toISOString().slice(5, 16);
}

describe('clock', () => {
  it('starts the fountain on 15 February at 13:50 in Hawaii', () => {
    expect(hawaii(MOMENTS.start)).toBe('02-15T13:50');
    expect(hawaii(PAUSE_START)).toBe('01-24T19:29');
    expect(hawaii(MOMENTS.firstOverflow)).toBe('02-14T13:05');
    expect(hawaii(MOMENTS.southTop)).toBe('02-15T15:51');
    expect(hawaii(MOMENTS.out)).toBe('02-15T23:38');
    expect(hawaii(minutesAt(CYCLE))).toBe('02-16T03:00');
  });

  it('always runs forward and reads back', () => {
    const minutes = UNITS.map(minutesAt);
    minutes.slice(1).forEach((minute, index) => expect(minute).toBeGreaterThan(minutes[index]));
    UNITS.forEach((unit) => expect(unitAt(minutesAt(unit))).toBeCloseTo(unit, 6));
  });

  it('stands at three in the morning where the time bar ends', () => {
    [99.5, CYCLE - SCRUBBER.step, CYCLE].forEach((unit) =>
      expect(hawaii(minutesAt(unit))).toBe('02-16T03:00'),
    );
  });

  it('puts the moments in order, at the units of the spec', () => {
    const units = MOMENT_IDS.map(unitOf);
    expect(units).toEqual(units.toSorted((a, b) => a - b));
    expect(units.map((unit) => Number(unit.toFixed(2)))).toEqual([
      32, 34.68, 48, 54.4, 55, 59.46, 62, 71.33, 72, 90, 93,
    ]);
  });

  it('joins the phases without a gap', () => {
    expect(PHASE_SPANS.refill[0]).toBe(0);
    expect(PHASE_SPANS.stop[1]).toBe(CYCLE);
    PHASE_IDS.forEach((id, index) => {
      const [from, to] = PHASE_SPANS[id];
      expect(phaseAt(from)).toBe(id);
      expect(phaseAt(to - 0.01)).toBe(id);
      if (index > 0) expect(from).toBe(PHASE_SPANS[PHASE_IDS[index - 1]][1]);
    });
    expect([47.9, 48, 87.9, 88].map(isFountaining)).toEqual([false, true, true, false]);
  });

  it('counts the days of the pause', () => {
    expect(minutesOfDay(0)).toBe(PAUSE_START);
    expect(minutesOfDay(22)).toBe(0);
    for (let day = 0; day <= 22; day += 1) {
      expect(pauseDay(minutesAt(unitAt(minutesOfDay(day))))).toBe(day);
    }
    expect(pauseDay(700)).toBe(22);
  });

  it('starts each day at midnight in Hawaii', () => {
    UNITS.map(minutesAt)
      .filter((minutes) => minutes <= 0)
      .forEach((minutes) => {
        const day = pauseDay(minutes);
        expect(hawaii(minutes).slice(0, 5)).toBe(hawaii(minutesOfDay(day)).slice(0, 5));
      });
    const midnight = minutesOfDay(17) - 13 * 60 - 50;
    expect([midnight - 1, midnight].map(pauseDay)).toEqual([16, 17]);
    expect([minutesOfDay(22), 1].map(isPauseOver)).toEqual([false, true]);
  });

  it('turns night into day once in the quiet days and joins the real clock', () => {
    expect(hawaii(lightMinutesAt(0))).toBe('02-14T05:00');
    expect(hawaii(lightMinutesAt(6))).toBe('02-14T06:45');
    expect(lightMinutesAt(20)).toBe(MOMENTS.firstOverflow);
    expect(lightMinutesAt(31.99)).toBe(lightMinutesAt(32));
    expect(lightMinutesAt(72)).toBe(minutesAt(72));
  });

  it('rests every chapter and every watch where its subject is on screen', () => {
    PRESET_IDS.forEach((preset) => expect(REST_UNITS[preset]).toBeGreaterThan(48));
    Object.values(WATCHES).forEach(({ span, from, still }) => {
      expect(from).toBeGreaterThan(span[0]);
      expect(still).toBeLessThan(span[1]);
    });
  });
});
