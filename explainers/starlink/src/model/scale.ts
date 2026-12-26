import { clamp, toDegrees, toRadians } from '@core/math';
import type { Place, Point } from '../ids';

export const KM_PER_UNIT = 100;
export const EARTH_RADIUS_KM = 6371;
export const EARTH_RADIUS = toUnits(EARTH_RADIUS_KM);
export const ORBIT_HEIGHT_KM = 480;
export const ORBIT_HEIGHT = toUnits(ORBIT_HEIGHT_KM);
export const ORBIT_RADIUS_KM = EARTH_RADIUS_KM + ORBIT_HEIGHT_KM;
export const GEO_HEIGHT_KM = 35_786;
export const LIGHT_KM_PER_MS = 299.792458;
export const GLASS_INDEX = 1.468;

export function toUnits(km: number): number {
  return km / KM_PER_UNIT;
}

export function dot(a: Point, b: Point): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function scaled([x, y, z]: Point, factor: number): Point {
  return [x * factor, y * factor, z * factor];
}

function gap(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function geographic(latN: number, lonE: number): Point {
  const latitude = toRadians(latN);
  const longitude = toRadians(lonE);
  return [
    Math.cos(latitude) * Math.cos(longitude),
    Math.cos(latitude) * Math.sin(longitude),
    Math.sin(latitude),
  ];
}

export function directionOf({ latN, lonE }: Place): Point {
  return geographic(latN, lonE);
}

function eastOf({ lonE }: Place): Point {
  const longitude = toRadians(lonE);
  return [-Math.sin(longitude), Math.cos(longitude), 0];
}

function northOf({ latN, lonE }: Place): Point {
  const latitude = toRadians(latN);
  const longitude = toRadians(lonE);
  return [
    -Math.sin(latitude) * Math.cos(longitude),
    -Math.sin(latitude) * Math.sin(longitude),
    Math.cos(latitude),
  ];
}

export function worldPoint(direction: Point, heightKm: number, boat: Place): Point {
  const radius = toUnits(EARTH_RADIUS_KM + heightKm);
  return [
    radius * dot(direction, eastOf(boat)),
    radius * dot(direction, directionOf(boat)) - EARTH_RADIUS,
    -radius * dot(direction, northOf(boat)),
  ];
}

export function groundKm(a: Point, b: Point): number {
  return EARTH_RADIUS_KM * Math.acos(clamp(dot(a, b), -1, 1));
}

export function slantKm(satellite: Point, place: Point): number {
  return gap(scaled(satellite, ORBIT_RADIUS_KM), scaled(place, EARTH_RADIUS_KM));
}

export function hopKm(a: Point, b: Point): number {
  return ORBIT_RADIUS_KM * gap(a, b);
}

export function elevationDeg(satellite: Point, place: Point): number {
  const cosine = clamp(dot(satellite, place), -1, 1);
  const above = ORBIT_RADIUS_KM * cosine - EARTH_RADIUS_KM;
  const beside = ORBIT_RADIUS_KM * Math.sqrt(1 - cosine * cosine);
  return toDegrees(Math.atan2(above, beside));
}

export function lightMs(km: number): number {
  return km / LIGHT_KM_PER_MS;
}

export function glassMs(km: number): number {
  return lightMs(km * GLASS_INDEX);
}
