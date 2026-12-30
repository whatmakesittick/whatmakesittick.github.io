import { beforeAll, describe, expect, it } from 'vitest';
import { dayOfYearText, dayText, exactPlaceTime, placeTime, worldTime } from './dates';
import { EVENTS } from './model';
import { initTestLocale } from './ui/testing';

const MORNING_UT = 31_620;
const NEW_YEAR = 'jan7';

describe('dates and times', () => {
  beforeAll(() => initTestLocale());

  it('write the time of the world with two digits and the time of a place without a zero', () => {
    expect(worldTime('aug2', MORNING_UT)).toBe('08:47');
    expect(placeTime('aug2', MORNING_UT, 1)).toBe('9:47');
    expect(placeTime('aug2', MORNING_UT, 2)).toBe('10:47');
    expect(exactPlaceTime('aug2', MORNING_UT + 5, 2)).toBe('10:47:05');
  });

  it('go on past midnight', () => {
    expect(placeTime('aug2', 23 * 3600, 2)).toBe('1:00');
    expect(dayText('aug2', 25 * 3600)).toBe('3 August');
  });

  it('name the day of every event', () => {
    expect(dayText('aug2')).toBe('2 August');
    expect(dayOfYearText('last')).toBe('12 August 2026');
    expect(dayText(NEW_YEAR, EVENTS[NEW_YEAR].nearestUt)).toBe('7 January');
  });
});
