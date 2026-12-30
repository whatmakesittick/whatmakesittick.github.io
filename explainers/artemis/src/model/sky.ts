import { FULL_TURN, clamp, lerp, smoothstep, toRadians, wrapAngle } from '@core/math';
import type { Direction, PlaceReading, Point, Run, SkyReading } from '../ids';
import { HOUR, MOMENTS } from './moments';
import { trackOf } from './moonPath';
import { placeAt } from './place';
import { EARTH_RADIUS_KM } from './scale';
import { cross, dot, normalised, scaled, sum } from './vectors';

export type Axes = readonly [right: Direction, up: Direction, toViewer: Direction];

const SUN = { start: toRadians(116.1), drift: toRadians(9), offPlane: toRadians(-3) } as const;
const PAD_SUN = {
  latitude: toRadians(28.63),
  declination: toRadians(4.73),
  hourAngle: toRadians(77.2),
  perHour: toRadians(15),
} as const;
const SUN_BLEND_SECONDS = 60;

const EQUATOR_AXES: readonly [x: Point, y: Point, north: Point] = [
  [-0.240744, -0.848293, -0.471637],
  [0.969993, -0.227298, -0.086306],
  [-0.033989, -0.478262, 0.877559],
];
const GREENWICH_AT_LIFTOFF = toRadians(169.0967);
const EARTH_LAP_SECONDS = 86_164.0905;

const NEAR_MOON = { from: 73_548, close: 30_348, leaving: 30_852, to: 77_652 } as const;
const MOON_ASIDE = toRadians(4);
const MOON_TIP = toRadians(93);
const HORIZON = { nearDeg: 8, farDeg: 3, from: 3, to: 4.5 } as const;

export function sunInPlane(seconds: number): Point {
  const share = clamp(seconds, 0, MOMENTS.end) / MOMENTS.end;
  const angle = SUN.start + SUN.drift * share;
  const flat = Math.cos(SUN.offPlane);
  return [flat * Math.cos(angle), flat * Math.sin(angle), Math.sin(SUN.offPlane)];
}

export function sunAtPad(seconds: number): Direction {
  const { latitude, declination, hourAngle, perHour } = PAD_SUN;
  const hour = hourAngle + (perHour * seconds) / HOUR;
  const [sinLat, cosLat] = [Math.sin(latitude), Math.cos(latitude)];
  const [sinDec, cosDec] = [Math.sin(declination), Math.cos(declination)];
  const west = cosDec * Math.sin(hour);
  const north = cosLat * sinDec - sinLat * cosDec * Math.cos(hour);
  const up = sinLat * sinDec + cosLat * cosDec * Math.cos(hour);
  return [-west, up, -north];
}

export function nearMoon(seconds: number, run: Run): number {
  if (run.kind === 'kept') return 0;
  const closest = run.kind === 'aimed' ? trackOf(run.pass).closestSeconds : MOMENTS.closest;
  const coming = smoothstep(seconds, closest - NEAR_MOON.from, closest - NEAR_MOON.close);
  const leaving = smoothstep(seconds, closest + NEAR_MOON.leaving, closest + NEAR_MOON.to);
  return coming * (1 - leaving);
}

function horizonBelow(heightKm: number): number {
  const { nearDeg, farDeg, from, to } = HORIZON;
  const share = smoothstep(Math.log10(Math.max(heightKm, 1)), from, to);
  return toRadians(lerp(nearDeg, farDeg, share));
}

function tipOf({ radiusKm, heightKm }: PlaceReading, near: number): number {
  const dip = Math.acos(clamp(EARTH_RADIUS_KM / Math.max(radiusKm, EARTH_RADIUS_KM), 0, 1));
  return lerp(Math.max(0, dip - horizonBelow(heightKm)), MOON_TIP, near);
}

function axesOf(aim: number, tip: number): Axes {
  const forward: Point = [Math.cos(aim), Math.sin(aim), 0];
  const normal: Point = [0, 0, 1];
  const into = sum(scaled(forward, Math.sin(tip)), scaled(normal, Math.cos(tip)));
  const up = sum(scaled(forward, -Math.cos(tip)), scaled(normal, Math.sin(tip)));
  return [cross(into, up), up, scaled(into, -1)];
}

export function onStage(axes: Axes, inPlane: Point): Point {
  return [dot(inPlane, axes[0]), dot(inPlane, axes[1]), dot(inPlane, axes[2])];
}

export function axesAt(seconds: number, run: Run, place = placeAt(seconds, run)): Axes {
  const { x, y, moonX, moonY } = place;
  const near = nearMoon(seconds, run);
  const toEarth = Math.atan2(-y, -x);
  const toMoon = Math.atan2(moonY - y, moonX - x);
  const aim = toEarth + near * (wrapAngle(toMoon - toEarth) - MOON_ASIDE);
  return axesOf(aim, tipOf(place, near));
}

function sunAt(seconds: number, axes: Axes): Direction {
  const inSpace = onStage(axes, sunInPlane(seconds));
  if (seconds >= MOMENTS.liftoff) return inSpace;
  const share = smoothstep(seconds, -SUN_BLEND_SECONDS, 0);
  return normalised(sum(scaled(sunAtPad(seconds), 1 - share), scaled(inSpace, share)));
}

function earthPrimeInPlane(seconds: number): Point {
  const turning = clamp(seconds, MOMENTS.liftoff, MOMENTS.air);
  const angle = GREENWICH_AT_LIFTOFF + (FULL_TURN * turning) / EARTH_LAP_SECONDS;
  const greenwich: Point = [Math.cos(angle), Math.sin(angle), 0];
  const [x, y, north] = EQUATOR_AXES;
  return [dot(x, greenwich), dot(y, greenwich), dot(north, greenwich)];
}

const EARTH_POLE: Point = [EQUATOR_AXES[0][2], EQUATOR_AXES[1][2], EQUATOR_AXES[2][2]];

export function skyAt(seconds: number, run: Run): SkyReading {
  const place = placeAt(seconds, run);
  const { x, y, moonX, moonY, radiusKm } = place;
  const axes = axesAt(seconds, run, place);
  const show = (inPlane: Point) => onStage(axes, normalised(inPlane));
  return {
    earth: show([-x, -y, 0]),
    moon: show([moonX - x, moonY - y, 0]),
    sun: sunAt(seconds, axes),
    north: onStage(axes, [0, 0, 1]),
    earthPole: onStage(axes, EARTH_POLE),
    earthPrime: onStage(axes, earthPrimeInPlane(seconds)),
    moonFace: show([-moonX, -moonY, 0]),
    axes,
    radiusKm,
    moonKm: Math.hypot(moonX - x, moonY - y),
  };
}
