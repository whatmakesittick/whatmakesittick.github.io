import { beforeAll, describe, expect, it } from 'vitest';
import { dayText, shortDayText, timeText } from './dates';
import { MOMENTS, minutesAt, minutesOfDay } from './model';
import { initTestLocale } from './ui/testing';

describe('dates and times', () => {
  beforeAll(() => initTestLocale());

  it('are those of Hawaii', () => {
    expect([dayText(0), timeText(0)]).toEqual(['15 February', '13:50']);
    expect(timeText(MOMENTS.southTop)).toBe('15:51');
    expect(timeText(MOMENTS.dusk)).toBe('18:30');
  });

  it('go on past midnight to three in the morning', () => {
    expect([dayText(609), timeText(609)]).toEqual(['15 February', '23:59']);
    expect([dayText(610), timeText(610)]).toEqual(['16 February', '00:00']);
    expect([dayText(minutesAt(100)), timeText(minutesAt(100))]).toEqual(['16 February', '03:00']);
  });

  it('do not fall back a minute when the clock is a hair too early', () => {
    expect(timeText(MOMENTS.dusk - 1e-9)).toBe('18:30');
  });

  it('name the days of the pause, long and short', () => {
    expect([0, 5, 17, 22].map((day) => dayText(minutesOfDay(day)))).toEqual([
      '24 January',
      '29 January',
      '10 February',
      '15 February',
    ]);
    expect(shortDayText(minutesOfDay(1))).toBe('25 Jan');
  });
});
