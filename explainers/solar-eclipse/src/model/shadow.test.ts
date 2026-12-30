import { describe, expect, it } from 'vitest';
import type { EventId } from '../ids';
import { shadowAt } from './elements';
import { EVENTS } from './months';
import { PLACES } from './places';
import { EARTH_POLE } from './scale';
import {
  axesOf,
  basisAt,
  coneRadius,
  fixedPoint,
  groundPoint,
  onEarth,
  onStage,
  probeAt,
  spotAt,
  spotHeading,
  spotSpeed,
} from './shadow';
import { cross, dot, minus } from './vectors';

const OVER_THE_STRAIT = 31_648;
const GREATEST = EVENTS.aug2.nearestUt;

function clock(hours: number, minutes: number, seconds = 0): number {
  return hours * 3600 + minutes * 60 + seconds;
}

describe('stage directions', () => {
  it('are square to each other, with the east at the pole times the prime meridian', () => {
    const { pole, prime, east90 } = axesOf(shadowAt('aug2', OVER_THE_STRAIT));
    cross(pole, prime).forEach((value, index) => expect(value).toBeCloseTo(east90[index], 12));
    expect(dot(pole, prime)).toBeCloseTo(0, 12);
  });

  it('take a point to the Earth and back', () => {
    const axes = axesOf(shadowAt('aug2', OVER_THE_STRAIT));
    const point = groundPoint(axes, PLACES.luxor);
    onStage(axes, onEarth(axes, point)).forEach((value, index) =>
      expect(value).toBeCloseTo(point[index], 12),
    );
  });

  it('turn the ground from west to east under a Sun that stands still', () => {
    const at = (ut: number) => groundPoint(axesOf(shadowAt('aug2', ut)), PLACES.luxor);
    expect(at(GREATEST)[0]).toBeGreaterThan(at(OVER_THE_STRAIT)[0]);
    expect(at(GREATEST)[2]).toBeGreaterThan(0.95);
  });

  it('put the poles on the short axis of the Earth', () => {
    expect(fixedPoint({ latitude: 90, longitude: 0 })[1]).toBeCloseTo(EARTH_POLE, 9);
    expect(fixedPoint({ latitude: 0, longitude: 90 })[2]).toBeCloseTo(-1, 9);
  });

  it('give a place its own east, north and up', () => {
    const axes = axesOf(shadowAt('aug2', OVER_THE_STRAIT));
    const { east, north, up } = basisAt(axes, PLACES.tarifa);
    cross(east, north).forEach((value, index) => expect(value).toBeCloseTo(up[index], 12));
    expect(dot(north, axes.pole)).toBeGreaterThan(0.8);
  });
});

describe('dark spot', () => {
  it('stands 58 km from Luxor at greatest eclipse, 255 km wide', () => {
    const spot = spotAt('aug2', GREATEST);
    expect(spot?.latitude).toBeCloseTo(25.5, 1);
    expect(spot?.longitude).toBeCloseTo(33.18, 1);
    expect(Math.abs((spot?.widthKm ?? 0) - 255)).toBeLessThan(2);
    expect(spot?.dark).toBe(true);
  });

  it('lands at sunrise in the Atlantic and leaves at sunset in the Indian Ocean', () => {
    const [landing, leaving] = [spotAt('aug2', clock(8, 25, 8)), spotAt('aug2', clock(11, 48, 18))];
    expect(Math.abs((landing?.latitude ?? 0) - 27.97)).toBeLessThan(0.6);
    expect(Math.abs((leaving?.latitude ?? 0) + 12.48)).toBeLessThan(0.5);
    expect([landing?.at[2], leaving?.at[2]].every((z) => (z ?? 1) < 0.08)).toBe(true);
    expect(spotAt('aug2', clock(8, 24))).toBeNull();
    expect(spotAt('aug2', clock(11, 49))).toBeNull();
  });

  it.each([
    ['Tarifa', OVER_THE_STRAIT, 4600],
    ['Sfax', clock(9, 11, 40), 3100],
    ['Luxor', clock(10, 5, 18), 2400],
    ['Mecca', clock(10, 26, 48), 2500],
  ] as const)('runs over the ground at %s as fast as in the facts', (_place, ut, kmh) => {
    expect(Math.abs((spotSpeed('aug2', ut) ?? 0) / kmh - 1)).toBeLessThan(0.02);
  });

  it('heads almost due east at Tarifa', () => {
    const axes = axesOf(shadowAt('aug2', OVER_THE_STRAIT));
    const { east } = basisAt(axes, PLACES.tarifa);
    expect(dot(spotHeading('aug2', OVER_THE_STRAIT) ?? [0, 0, 0], east)).toBeGreaterThan(0.99);
  });

  it('passes 34 km south of Tarifa', () => {
    const axes = axesOf(shadowAt('aug2', OVER_THE_STRAIT));
    const spot = spotAt('aug2', OVER_THE_STRAIT);
    const away = minus(groundPoint(axes, PLACES.tarifa), spot?.at ?? [0, 0, 0]);
    expect(Math.abs(Math.hypot(...away) * 6378 - 34)).toBeLessThan(3);
  });

  it('is a ring in February, because the dark cone ends above the ground', () => {
    const spot = spotAt('feb6', EVENTS.feb6.nearestUt);
    expect(spot?.dark).toBe(false);
    expect(coneRadius(shadowAt('feb6', EVENTS.feb6.nearestUt), 'dark', 0)).toBeLessThan(0);
  });
});

describe('probe', () => {
  it.each([
    [0, 100],
    [500, 87],
    [1000, 67],
    [1500, 49],
    [2000, 31],
    [2500, 16],
    [3000, 4],
    [3400, 0],
  ])('sees at %i km from the middle about %i %% covered', (km, percent) => {
    expect(Math.abs(probeAt('aug2', GREATEST, km).covered * 100 - percent)).toBeLessThan(1);
  });

  it('names the cone it stands in', () => {
    const where = (km: number) => probeAt('aug2', GREATEST, km).where;
    expect([where(0), where(150), where(3300), where(3450)]).toEqual([
      'dark',
      'pale',
      'pale',
      'outside',
    ]);
  });

  it('stays on the Earth over the whole slider', () => {
    expect(probeAt('aug2', GREATEST, 3500).at).not.toBeNull();
  });
});

describe('every event', () => {
  it.each(Object.keys(EVENTS) as EventId[])('%s passes the Earth as in the facts', (event) => {
    const { nearestUt, missKm } = EVENTS[event];
    const { x, y } = shadowAt(event, nearestUt);
    const kilometres = Math.sign(y) * Math.hypot(x, y) * 6378.137;
    expect(Math.abs(kilometres - missKm)).toBeLessThan(20);
    const later = shadowAt(event, nearestUt + 60);
    const earlier = shadowAt(event, nearestUt - 60);
    expect(Math.hypot(later.x, later.y)).toBeGreaterThan(Math.hypot(x, y));
    expect(Math.hypot(earlier.x, earlier.y)).toBeGreaterThan(Math.hypot(x, y));
  });
});
