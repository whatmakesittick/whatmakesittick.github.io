import { describe, expect, it } from 'vitest';
import { FULL_TURN, toDegrees } from '@core/math';
import { moonRimData } from '../scene/geometry/moonRim.data';
import { readRimHeights } from '../scene/geometry/moonRimData';
import { MOMENT_UNITS, TARIFA_RUN, secondsAt } from './clock';
import { circumstancesOf, lookAt } from './local';
import { angleOf, atAngle, beadsAt, diamondOf, rimHeight, rimRadius } from './rim';
import type { Bead, RimProfile } from './rim';

const PROFILE: RimProfile = { heights: readRimHeights(moonRimData) };
const { c2, c3, zenithAngle } = circumstancesOf('aug2', 'tarifa');

function beads(ut: number): readonly Bead[] {
  return beadsAt(PROFILE, lookAt('aug2', 'tarifa', ut), zenithAngle);
}

const atUnit = (unit: number) => beads(secondsAt(unit, TARIFA_RUN));

describe('rim', () => {
  it('reads its heights round the whole Moon', () => {
    const step = FULL_TURN / PROFILE.heights.length;
    expect(rimHeight(PROFILE, 0)).toBeCloseTo(PROFILE.heights[0], 6);
    expect(rimHeight(PROFILE, 7.5 * step)).toBeCloseTo(
      (PROFILE.heights[7] + PROFILE.heights[8]) / 2,
      6,
    );
    expect(rimHeight(PROFILE, FULL_TURN + step)).toBeCloseTo(rimHeight(PROFILE, step), 5);
    expect(rimRadius(PROFILE, 1, 0)).toBeCloseTo(1, 2);
  });

  it('counts angles from up, against the clock', () => {
    expect(atAngle(FULL_TURN / 4)[0]).toBeCloseTo(-1, 9);
    expect(angleOf(atAngle(1.3))).toBeCloseTo(1.3, 9);
  });
});

describe('beads', () => {
  it.each([
    ['aug2', 'tarifa'],
    ['aug2', 'luxor'],
    ['aug2', 'mecca'],
    ['last', 'leon'],
  ] as const)('go out and return with the dark of %s at %s', (event, place) => {
    const { dark, zenithAngle: angle } = circumstancesOf(event, place);
    if (!dark) throw new Error('It never gets dark there');
    const count = (ut: number) => beadsAt(PROFILE, lookAt(event, place, ut), angle).length;
    expect([dark.from - 0.15, dark.to + 0.15].every((ut) => count(ut) > 0)).toBe(true);
    for (let ut = dark.from; ut <= dark.to; ut += 0.5) expect(count(ut), `${ut}`).toBe(0);
    expect(count(dark.to)).toBe(0);
  });

  it('break the last crescent into many, at the lower left', () => {
    const last = atUnit(MOMENT_UNITS.beads);
    expect(last.length).toBeGreaterThan(5);
    last.forEach(({ angle }) => expect(Math.abs(toDegrees(angle) - 151)).toBeLessThan(15));
  });

  it('leave one diamond at the end of the light', () => {
    expect(diamondOf(atUnit(MOMENT_UNITS.beads))).toBeNull();
    const diamond = diamondOf(atUnit(MOMENT_UNITS.diamond));
    expect(Math.abs(toDegrees(diamond?.angle ?? 0) - 145)).toBeLessThan(2);
  });

  it('bring a second diamond back at the top', () => {
    const diamond = diamondOf(atUnit(MOMENT_UNITS.back));
    expect(Math.min(diamond?.at[1] ?? 0, 1)).toBeGreaterThan(0.99);
  });

  it('are all gone while the glasses may come off', () => {
    for (let ut = (c2 ?? 0) + 3; ut <= (c3 ?? 0) - 3; ut += 1) expect(beads(ut)).toHaveLength(0);
    expect(diamondOf([])).toBeNull();
  });

  it('are one unbroken ring of light before the first bite', () => {
    const [ring] = beads((c2 ?? 0) - 5000);
    expect(ring.width).toBeCloseTo(FULL_TURN, 6);
  });
});
