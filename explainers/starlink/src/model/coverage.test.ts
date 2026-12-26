import { describe, expect, it } from 'vitest';
import { HEIGHT_IDS } from '../ids';
import {
  HEIGHTS,
  HEIGHT_RANGE,
  HEIGHT_SLIDER,
  acrossKm,
  earthShare,
  fewest,
  groundAngleRad,
  heightAt,
  positionOf,
  upDownMs,
} from './coverage';
import { EARTH_RADIUS_KM } from './scale';

const TABLE = [
  { heightKm: 480, position: 0, across: 1682, percent: 0.43, digits: 2, fewest: 230, ms: 3.2 },
  { heightKm: 550, position: 3.2, across: 1881, percent: 0.54, digits: 2, fewest: 184, ms: 3.7 },
  { heightKm: 1200, position: 21.3, across: 3403, percent: 1.77, digits: 2, fewest: 57, ms: 8 },
  {
    heightKm: 35_786,
    position: 100,
    across: 12_705,
    percent: 22.9,
    digits: 1,
    fewest: 5,
    ms: 238.7,
  },
];

describe('coverage', () => {
  it.each(TABLE)('sees $across km across from $heightKm km', (row) => {
    expect(positionOf(row.heightKm)).toBeCloseTo(row.position, 1);
    expect(acrossKm(row.heightKm)).toBeCloseTo(row.across, 0);
    expect(100 * earthShare(row.heightKm)).toBeCloseTo(row.percent, row.digits);
    expect(fewest(row.heightKm)).toBe(row.fewest);
    expect(upDownMs(row.heightKm)).toBeCloseTo(row.ms, 1);
  });

  it('crosses the gap four times for a question and its answer', () => {
    expect(2 * upDownMs(HEIGHT_RANGE.min)).toBeCloseTo(6.4, 1);
    expect(2 * upDownMs(HEIGHT_RANGE.max)).toBeCloseTo(477, 0);
  });

  it('reaches about 1,700 km without lasers', () => {
    expect(groundAngleRad(HEIGHT_RANGE.min) * EARTH_RADIUS_KM).toBeCloseTo(841, 0);
  });

  it('starts and ends the slider at the exact heights and rises in between', () => {
    expect(heightAt(HEIGHT_SLIDER.min)).toBe(HEIGHT_RANGE.min);
    expect(heightAt(HEIGHT_SLIDER.max)).toBe(HEIGHT_RANGE.max);
    const heights = Array.from({ length: HEIGHT_SLIDER.max + 1 }, (_, step) => heightAt(step));
    heights.slice(1).forEach((height, step) => expect(height).toBeGreaterThan(heights[step]));
  });

  it('rounds the height to steps that grow with it', () => {
    expect(heightAt(10) % 10).toBe(0);
    expect(heightAt(40) % 50).toBe(0);
    expect(heightAt(80) % 100).toBe(0);
  });

  it('brings every height of the buttons back from its place on the slider', () => {
    HEIGHT_IDS.forEach((id) =>
      expect(heightAt(Math.round(positionOf(HEIGHTS[id])))).toBe(HEIGHTS[id]),
    );
  });
});
