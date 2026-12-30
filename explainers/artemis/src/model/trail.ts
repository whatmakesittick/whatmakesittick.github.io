import { clamp } from '@core/math';
import type { PlaceReading, Point, Run, TrailPoint } from '../ids';
import { nodesOf } from './clock';
import { HOUR, MOMENTS } from './moments';
import { placeAt } from './place';
import { EARTH_RADIUS_KM, METRES_PER_KM, MOON_RADIUS_KM } from './scale';
import { axesAt, nearMoon, onStage } from './sky';
import { dot, scaled } from './vectors';

export const TRAIL_POINTS = 24;
export const TRAIL_SHELL_M = 2000;
export const TRAIL_START_M = 12;

const FARTHEST_KM = 400_000;
const SLOWEST_KMH = 20;
const SURFACE_MARGIN_KM = 1;
const SPIN_PER_SECOND = (1.8 * Math.PI) / 180 / 482;

const REACHES_KM = Array.from({ length: TRAIL_POINTS }, (_, index) => {
  const first = TRAIL_START_M / METRES_PER_KM;
  return first * (FARTHEST_KM / first) ** (index / (TRAIL_POINTS - 1));
});

type Flat = readonly [x: number, y: number];

function turned([x, y]: Flat, angle: number): Flat {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [x * cos - y * sin, x * sin + y * cos];
}

function groundShare(seconds: number): number {
  return 1 - clamp((seconds - MOMENTS.core) / (MOMENTS.raise - MOMENTS.core), 0, 1);
}

function offsetOf(here: PlaceReading, then: PlaceReading, near: number, spin: number): Point {
  const [x, y] = turned([then.x, then.y], -spin);
  return [
    x - here.x - near * (then.moonX - here.moonX),
    y - here.y - near * (then.moonY - here.moonY),
    0,
  ];
}

function hides(point: Point, centre: Point, surfaceKm: number): boolean {
  const radiusKm = surfaceKm - SURFACE_MARGIN_KM;
  const reach = Math.hypot(...point);
  const along = dot(point, centre) / reach;
  if (along <= 0) return false;
  const aside2 = dot(centre, centre) - along ** 2;
  if (aside2 >= radiusKm ** 2) return false;
  const entry = along - Math.sqrt(radiusKm ** 2 - aside2);
  return entry > 0 && entry < reach;
}

function pulledIn(point: Point): Point {
  const metres = scaled(point, METRES_PER_KM);
  const reach = Math.hypot(...metres);
  return reach > TRAIL_SHELL_M ? scaled(metres, TRAIL_SHELL_M / reach) : metres;
}

export function trailAt(seconds: number, run: Run): readonly TrailPoint[] {
  const here = placeAt(seconds, run);
  const axes = axesAt(seconds, run, here);
  const near = nearMoon(seconds, run);
  const last = nodesOf(run)[nodesOf(run).length - 1][1];
  const pace = Math.max(here.speedKmh, SLOWEST_KMH) / HOUR;
  const toEarth: Point = [-here.x, -here.y, 0];
  const toMoon: Point = [here.moonX - here.x, here.moonY - here.y, 0];
  const pointAt = (reachKm: number, flown: boolean): TrailPoint => {
    const wanted = seconds + ((flown ? -1 : 1) * reachKm) / pace;
    const then = clamp(wanted, Math.min(seconds, MOMENTS.liftoff), last);
    const spin =
      seconds < MOMENTS.air ? SPIN_PER_SECOND * (then - seconds) * groundShare(seconds) : 0;
    const offset = offsetOf(here, placeAt(then, run), near, spin);
    const hidden =
      Math.hypot(...offset) > 0 &&
      (hides(offset, toEarth, EARTH_RADIUS_KM) || hides(offset, toMoon, MOON_RADIUS_KM));
    return { at: pulledIn(onStage(axes, offset)), flown, seen: !hidden };
  };
  return [
    ...REACHES_KM.toReversed().map((reach) => pointAt(reach, true)),
    ...REACHES_KM.map((reach) => pointAt(reach, false)),
  ];
}
