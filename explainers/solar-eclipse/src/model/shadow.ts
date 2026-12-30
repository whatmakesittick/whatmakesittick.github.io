import { toDegrees, toRadians } from '@core/math';
import type { Axes, EventId, LocalBasis, Probe, Shadow, Spot, Vec2, Vec3, WhereId } from '../ids';
import { coveredShare } from './cover';
import { shadowAt } from './elements';
import { EARTH_KM, EARTH_POLE } from './scale';
import { cross, dot, minus, normalised, scaled, sum } from './vectors';

const HOUR_S = 3600;
const FLATNESS = 1 / EARTH_POLE ** 2 - 1;

export interface Site {
  readonly latitude: number;
  readonly longitude: number;
}

export function axesOf({ d, mu }: Shadow): Axes {
  const [sinD, cosD, sinMu, cosMu] = [Math.sin(d), Math.cos(d), Math.sin(mu), Math.cos(mu)];
  return {
    pole: [0, cosD, sinD],
    prime: [sinMu, -cosMu * sinD, cosMu * cosD],
    east90: [cosMu, sinMu * sinD, -sinMu * cosD],
  };
}

export function onStage({ pole, prime, east90 }: Axes, [x, y, z]: Vec3): Vec3 {
  return sum(scaled(prime, x), scaled(pole, y), scaled(east90, -z));
}

export function onEarth({ pole, prime, east90 }: Axes, point: Vec3): Vec3 {
  return [dot(point, prime), dot(point, pole), -dot(point, east90)];
}

export function fixedPoint({ latitude, longitude }: Site): Vec3 {
  const reduced = Math.atan(EARTH_POLE * Math.tan(toRadians(latitude)));
  const [across, along] = [Math.cos(reduced), toRadians(longitude)];
  return [across * Math.cos(along), EARTH_POLE * Math.sin(reduced), -across * Math.sin(along)];
}

export function fixedNormal({ latitude, longitude }: Site): Vec3 {
  const [up, along] = [toRadians(latitude), toRadians(longitude)];
  return [Math.cos(up) * Math.cos(along), Math.sin(up), -Math.cos(up) * Math.sin(along)];
}

export function groundPoint(axes: Axes, site: Site): Vec3 {
  return onStage(axes, fixedPoint(site));
}

export function basisAt(axes: Axes, site: Site): LocalBasis {
  const up = onStage(axes, fixedNormal(site));
  const east = normalised(cross(axes.pole, up));
  return { east, north: cross(up, east), up };
}

export function siteOf([x, y, z]: Vec3): Site {
  return {
    latitude: toDegrees(Math.atan2(y, EARTH_POLE ** 2 * Math.hypot(x, z))),
    longitude: toDegrees(Math.atan2(-z, x)),
  };
}

export function groundUnder({ pole }: Axes, x: number, y: number): Vec3 | null {
  const [, cosD, sinD] = pole;
  const a = 1 + FLATNESS * sinD ** 2;
  const b = 2 * FLATNESS * y * cosD * sinD;
  const c = x ** 2 + y ** 2 + FLATNESS * (y * cosD) ** 2 - 1;
  const inside = b ** 2 - 4 * a * c;
  return inside < 0 ? null : [x, y, (Math.sqrt(inside) - b) / (2 * a)];
}

export type ConeId = 'dark' | 'pale';

export function coneRadius({ l1, l2, tanF1, tanF2 }: Shadow, cone: ConeId, z: number): number {
  return cone === 'pale' ? l1 - z * tanF1 : z * tanF2 - l2;
}

export interface Discs {
  readonly offset: Vec2;
  readonly ratio: number;
  readonly separation: number;
  readonly half: number;
}

export function discsFrom({ x, y, l1, l2, tanF1, tanF2 }: Shadow, [xi, eta, zeta]: Vec3): Discs {
  const pale = l1 - zeta * tanF1;
  const dark = l2 - zeta * tanF2;
  const half = (pale + dark) / 2;
  const offset: Vec2 = [(x - xi) / half, (y - eta) / half];
  return { offset, ratio: (pale - dark) / (pale + dark), separation: Math.hypot(...offset), half };
}

export function spotAt(event: EventId, ut: number): Spot | null {
  const shadow = shadowAt(event, ut);
  const axes = axesOf(shadow);
  const at = groundUnder(axes, shadow.x, shadow.y);
  if (at === null) return null;
  const radius = shadow.l2 - at[2] * shadow.tanF2;
  return {
    at,
    ...siteOf(onEarth(axes, at)),
    widthKm: 2 * Math.abs(radius) * EARTH_KM,
    dark: radius < 0,
  };
}

export function darkConeTouches(event: EventId, ut: number): boolean {
  const shadow = shadowAt(event, ut);
  const { x, y, l2 } = shadow;
  const inward = 1 + l2 / Math.hypot(x, y);
  return l2 < 0 && groundUnder(axesOf(shadow), x * inward, y * inward) !== null;
}

function spotVelocity(event: EventId, ut: number): Vec3 | null {
  const [before, after] = [spotAt(event, ut - 0.5), spotAt(event, ut + 0.5)];
  if (before === null || after === null) return null;
  return minus(fixedPoint(after), fixedPoint(before));
}

export function spotSpeed(event: EventId, ut: number): number | null {
  const velocity = spotVelocity(event, ut);
  return velocity === null ? null : Math.hypot(...velocity) * EARTH_KM * HOUR_S;
}

export function spotHeading(event: EventId, ut: number): Vec3 | null {
  const velocity = spotVelocity(event, ut);
  return velocity === null ? null : normalised(onStage(axesOf(shadowAt(event, ut)), velocity));
}

function whereOf({ ratio, separation }: Discs): WhereId {
  if (separation >= 1 + ratio) return 'outside';
  return ratio >= 1 && separation <= ratio - 1 ? 'dark' : 'pale';
}

export function probeAt(event: EventId, ut: number, km: number): Probe {
  const shadow = shadowAt(event, ut);
  const away = km / EARTH_KM;
  const at = groundUnder(axesOf(shadow), shadow.x, shadow.y + away);
  const discs = discsFrom(shadow, at ?? [shadow.x, shadow.y + away, 0]);
  const { offset, ratio, separation } = discs;
  return { km, at, offset, ratio, covered: coveredShare(ratio, separation), where: whereOf(discs) };
}
