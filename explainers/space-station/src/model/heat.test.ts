import { describe, expect, it } from 'vitest';
import { heatGlow, temperatureFor, wingHeat } from './heat';
import { LOOP_LIMIT_KW, LOOP_LOAD_KW } from './loops';
import { runAt } from './run';

describe('heat of one radiator wing', () => {
  it.each([
    [-40, 72, 32],
    [0, 135, 95],
  ])('at %i degrees sends out %i kW and gets rid of %i kW', (celsius, sent, net) => {
    const heat = wingHeat(celsius);
    expect(Math.abs(heat.sent - sent)).toBeLessThanOrEqual(1);
    expect(Math.abs(heat.net - net)).toBeLessThanOrEqual(1);
  });

  it('finds the temperature for a load', () => {
    expect(temperatureFor(30)).toBeCloseTo(-41, 0);
    expect(temperatureFor(35)).toBeCloseTo(-37, 0);
    expect(temperatureFor(0)).toBeCloseTo(-72, 0);
    [-60, -20, 10].forEach((value) =>
      expect(temperatureFor(wingHeat(value).net)).toBeCloseTo(value, 6),
    );
  });

  it('glows from the level of the truss up to the top of the ramp', () => {
    expect(heatGlow(-5)).toBe(0.2);
    expect(heatGlow(30)).toBeCloseTo(0.77);
    expect(heatGlow(500)).toBe(1);
  });

  it('glows visibly brighter when loop A takes more', () => {
    expect(heatGlow(LOOP_LIMIT_KW) - heatGlow(LOOP_LOAD_KW)).toBeGreaterThan(0.08);
  });

  it('lets the chosen temperature win over the run', () => {
    const { port, starboard } = runAt(60, { radiatorTemperature: 0, turning: 'story' }).wings;
    expect(port.net).toBe(starboard.net);
    expect(port.temperature).toBe(0);
  });
});
