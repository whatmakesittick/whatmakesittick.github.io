import { describe, expect, it } from 'vitest';
import {
  CYCLE,
  DAY_RANGE,
  FORECAST_RANGE,
  LAUNCH_RANGE,
  MOMENTS,
  PAUSE_START,
  RECORDS,
  forecastOn,
  heightOf,
  minutesAt,
  minutesOfDay,
  pauseDay,
  speedOf,
  unitOf,
} from '../model';
import {
  createAssemblyState,
  dayNow,
  launchNow,
  launchSlider,
  liveForecast,
  liveTilt,
  minutesOnDay,
  sliderDay,
  southFountainM,
  tallestShownM,
  toldSpeed,
} from './derived';
import { createVolcanoStore } from './store';

const STEP = 0.05;

function at(phase: number) {
  return { ...createVolcanoStore().getState(), phase };
}

describe('the day of the quiet time', () => {
  it('leads from the slider to the clock and back', () => {
    for (let day = DAY_RANGE.min; day <= DAY_RANGE.max; day += 0.25) {
      expect(dayNow(minutesOnDay(day))).toBeCloseTo(day);
    }
    expect(minutesOnDay(0)).toBe(PAUSE_START);
    for (let day = 0; day <= DAY_RANGE.max; day += 1) {
      expect(minutesOnDay(day)).toBe(minutesOfDay(day));
      expect(pauseDay(minutesOnDay(day))).toBe(day);
    }
  });

  it('glides along the slider while the clock runs', () => {
    for (let unit = 0; unit < CYCLE; unit += STEP) {
      const moved = dayNow(minutesAt(unit + STEP)) - dayNow(minutesAt(unit));
      expect(moved).toBeGreaterThanOrEqual(0);
      expect(moved).toBeLessThan(0.15);
    }
    expect(dayNow(minutesAt(CYCLE))).toBe(DAY_RANGE.max);
    expect(sliderDay(PAUSE_START)).toBe(FORECAST_RANGE.min);
  });
});

describe('the forecast on the page', () => {
  it('is the one of the day that the clock shows', () => {
    for (let phase = 0; phase < CYCLE; phase += STEP) {
      const day = pauseDay(minutesAt(phase));
      expect(liveForecast({ phase })).toEqual(forecastOn(day));
    }
    expect(liveForecast({ phase: 0 })).toBeNull();
    expect(liveForecast({ phase: 48 })?.started).toBe(true);
  });
});

describe('the fountain on the page', () => {
  it('follows the clock until the reader picks a speed', () => {
    const live = at(70);
    expect(launchNow(live)).toBeCloseTo(speedOf(southFountainM(live)));
    const launched = { ...live, launchMs: 60 };
    expect(launchNow(launched)).toBe(60);
    expect(southFountainM(launched)).toBeCloseTo((60 * 60) / (2 * 9.81), 0);
    expect(launchSlider(0)).toBe(LAUNCH_RANGE.min);
  });

  it('has one height for each speed that the page writes, and the scene still glides', () => {
    const live = at(unitOf('southTop'));
    const heights = [43.5, 44, 44.2, 44.49].map((launchMs) => {
      const state = { ...live, launchMs };
      expect(toldSpeed(state)).toBe(44);
      expect(createAssemblyState(state).vents.south.fountainM).toBeCloseTo(heightOf(launchMs));
      return southFountainM(state);
    });
    expect(new Set(heights).size).toBe(1);
    const record = { ...live, launchMs: speedOf(RECORDS.episode43) };
    expect([toldSpeed(record), southFountainM(record)]).toEqual([
      record.launchMs,
      expect.closeTo(RECORDS.episode43),
    ]);
  });

  it('is read at the taller of the two vents', () => {
    const early = at(50);
    expect(tallestShownM(early)).toBeGreaterThan(southFountainM(early));
    expect(tallestShownM(at(60))).toBeGreaterThanOrEqual(southFountainM(at(60)));
  });

  it('is read at the south vent once the reader throws the lava', () => {
    const slow = { ...at(60), launchMs: 44 };
    expect(tallestShownM(slow)).toBe(southFountainM(slow));
  });

  it('has the tilt of the clock beside it', () => {
    expect(liveTilt({ phase: 48 })).toBe(31);
    expect(minutesAt(CYCLE)).toBeGreaterThan(MOMENTS.out);
  });
});
