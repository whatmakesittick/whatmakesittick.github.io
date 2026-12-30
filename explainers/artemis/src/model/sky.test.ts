import { describe, expect, it } from 'vitest';
import { toDegrees } from '@core/math';
import type { Direction, Run } from '../ids';
import { CYCLE, FLIGHT, KEPT, aimedRun, secondsAt } from './clock';
import { MOMENTS } from './moments';
import { EARTH_RADIUS_KM, MOON_RADIUS_KM } from './scale';
import { nearMoon, skyAt, sunAtPad } from './sky';
import { cross, dot } from './vectors';

const RUNS: readonly Run[] = [FLIGHT, KEPT, aimedRun(1545), aimedRun(11_545)];
const NOON_SECONDS = -18_528;
const MOST_TURN_DEG = 6.5;
const PAD = { latitude: 28.63, longitude: -80.62 };

function angleBetween(a: Direction, b: Direction): number {
  return toDegrees(Math.acos(Math.min(1, dot(a, b))));
}

function wideDeg(radiusKm: number, distanceKm: number): number {
  return toDegrees(Math.asin(radiusKm / distanceKm));
}

function at(unit: number, run: Run = FLIGHT) {
  return skyAt(secondsAt(unit, run), run);
}

function unitsWhere(holds: (unit: number) => boolean, from: number, to: number): number[] {
  const count = Math.round((to - from) * 100);
  return Array.from({ length: count + 1 }, (_, index) => from + index / 100).filter(holds);
}

function hidden(target: 'earth' | 'sun', unit: number): boolean {
  const sky = at(unit);
  return angleBetween(sky.moon, sky[target]) < wideDeg(MOON_RADIUS_KM, sky.moonKm);
}

function sunBehindEarth(unit: number): boolean {
  const { earth, sun, radiusKm } = at(unit);
  return angleBetween(earth, sun) < wideDeg(EARTH_RADIUS_KM, radiusKm);
}

function overEarth({ earthPole, earthPrime }: ReturnType<typeof skyAt>, up: Direction) {
  const east = cross(earthPole, earthPrime);
  return {
    latitude: toDegrees(Math.asin(dot(up, earthPole))),
    longitude: toDegrees(Math.atan2(dot(up, east), dot(up, earthPrime))),
  };
}

describe('sky', () => {
  it('has unit directions and square axes at every moment', () => {
    RUNS.forEach((run) => {
      for (let unit = 0; unit <= CYCLE; unit += 0.5) {
        const { earth, moon, sun, north, earthPole, earthPrime, moonFace, axes } = at(unit, run);
        [earth, moon, sun, north, earthPole, earthPrime, moonFace, ...axes].forEach((direction) =>
          expect(Math.hypot(...direction)).toBeCloseTo(1, 6),
        );
        expect(dot(earthPole, earthPrime)).toBeCloseTo(0, 5);
        expect(dot(axes[0], axes[1])).toBeCloseTo(0, 9);
      }
    });
  });

  it('keeps the ground straight below on the pad', () => {
    const { earth } = at(12);
    expect(earth[1]).toBeCloseTo(-1, 4);
  });

  it('lets the Sun sink in the west before liftoff', () => {
    const heights = [NOON_SECONDS, -3600, 0].map((seconds) => sunAtPad(seconds)[1]);
    expect(heights[0]).toBeGreaterThan(heights[1]);
    expect(heights[1]).toBeGreaterThan(heights[2]);
    expect(sunAtPad(0)[0]).toBeLessThan(-0.9);
    expect(toDegrees(Math.asin(at(12).sun[1]))).toBeCloseTo(13.5, 0);
  });

  it('sets the Sun once over the wings and brings it back', () => {
    const dark = unitsWhere(sunBehindEarth, 45, 52.5);
    expect(dark[0]).toBeCloseTo(47.94, 1);
    expect(dark[dark.length - 1]).toBeCloseTo(50.94, 1);
  });

  it('hides the Earth behind the Moon for about 40 minutes', () => {
    const units = unitsWhere((unit) => hidden('earth', unit), 66, 78);
    const [first, last] = [units[0], units[units.length - 1]];
    expect(first).toBeCloseTo(71.37, 1);
    expect(last).toBeCloseTo(72.65, 1);
    const minutes = (secondsAt(last, FLIGHT) - secondsAt(first, FLIGHT)) / 60;
    expect(Math.abs(minutes - 41)).toBeLessThan(2);
  });

  it('covers the Sun with the Moon after the passage', () => {
    const units = unitsWhere((unit) => hidden('sun', unit), 66, 82);
    expect(units[0]).toBeCloseTo(74.19, 1);
  });

  it('shows the Moon far wider than the Earth at the closest point', () => {
    const { moonKm, radiusKm } = at(72);
    expect(2 * wideDeg(MOON_RADIUS_KM, moonKm)).toBeCloseTo(24, 0);
    expect(2 * wideDeg(EARTH_RADIUS_KM, radiusKm)).toBeCloseTo(1.8, 1);
  });

  it('frames the Moon only near the closest point', () => {
    expect(nearMoon(MOMENTS.closest, FLIGHT)).toBe(1);
    expect(nearMoon(MOMENTS.push, FLIGHT)).toBe(0);
    expect(nearMoon(MOMENTS.air, FLIGHT)).toBe(0);
    expect(nearMoon(400, KEPT)).toBe(0);
  });

  it('turns the Earth so that the pad lies under the rocket and the Pacific under the capsule', () => {
    const [start, end] = [at(12), at(100)];
    const up = ({ earth }: typeof start): Direction => [-earth[0], -earth[1], -earth[2]];
    const pad = overEarth(start, up(start));
    expect(pad.latitude).toBeCloseTo(PAD.latitude, 1);
    expect(pad.longitude).toBeCloseTo(PAD.longitude, 1);
    const sea = overEarth(end, up(end));
    expect(Math.abs(sea.latitude - 32.3)).toBeLessThan(5);
    expect(Math.abs(sea.longitude + 117.8)).toBeLessThan(5);
  });

  it('never swings faster than the eye can follow', () => {
    RUNS.forEach((run) => {
      let last = at(12, run);
      for (let unit = 12.05; unit <= CYCLE; unit += 0.05) {
        const sky = at(unit, run);
        (['earth', 'moon', 'sun', 'north'] as const).forEach((key) =>
          expect(angleBetween(sky[key], last[key])).toBeLessThan(MOST_TURN_DEG),
        );
        last = sky;
      }
    });
  });
});
