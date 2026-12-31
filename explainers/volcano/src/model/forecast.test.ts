import { describe, expect, it } from 'vitest';
import { minutesOfDay } from './clock';
import { START_BAND, forecastOn } from './forecast';
import { valueAt } from './tables';

const DATE = { from: Date.UTC(2026, 0, 24, 13, 50), day: 86_400_000 } as const;
const REAL_START = 22;

const WINDOWS: readonly (readonly [day: number, from: string, to: string, holds: boolean])[] = [
  [5, '02-05', '02-07', false],
  [6, '02-05', '02-08', false],
  [7, '02-05', '02-09', false],
  [8, '02-06', '02-09', false],
  [9, '02-06', '02-09', false],
  [10, '02-07', '02-10', false],
  [11, '02-07', '02-11', false],
  [12, '02-08', '02-12', false],
  [13, '02-08', '02-12', false],
  [14, '02-09', '02-13', false],
  [15, '02-09', '02-14', false],
  [16, '02-09', '02-14', false],
  [17, '02-10', '02-15', true],
  [18, '02-11', '02-16', true],
  [19, '02-12', '02-17', true],
  [20, '02-13', '02-17', true],
  [21, '02-14', '02-18', true],
];

function dateOf(day: number): string {
  return new Date(DATE.from + day * DATE.day).toISOString().slice(5, 10);
}

describe('the forecast', () => {
  it.each(WINDOWS)('on day %i names %s to %s', (day, from, to, holds) => {
    const forecast = forecastOn(day);
    expect(forecast).toMatchObject({ day, started: false });
    if (!forecast) return;
    expect([dateOf(forecast.from), dateOf(forecast.to)]).toEqual([from, to]);
    const startDay = dateOf(REAL_START);
    expect(dateOf(forecast.from) <= startDay && startDay <= dateOf(forecast.to)).toBe(holds);
  });

  it('waits for five readings and never looks back', () => {
    [0, 1, 4, 4.9].forEach((day) => expect(forecastOn(day)).toBeNull());
    WINDOWS.forEach(([day]) => expect(forecastOn(day)?.from).toBeGreaterThanOrEqual(day));
  });

  it('keeps its last word when the fountain has started', () => {
    const last = forecastOn(REAL_START);
    expect(last).toEqual({ ...forecastOn(REAL_START - 1), started: true });
    expect(minutesOfDay(REAL_START)).toBe(0);
  });

  it('carries its line on to the top of the band', () => {
    const forecast = forecastOn(12);
    if (!forecast) throw new Error('No forecast on day 12');
    const { line, from, to } = forecast;
    expect(line[0][0]).toBe(2);
    expect(line[1]).toEqual([to, expect.closeTo(START_BAND[1], 6)]);
    expect(valueAt(line, from)).toBeCloseTo(START_BAND[0], 6);
  });
});
