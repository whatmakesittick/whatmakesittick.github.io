import {
  Box3,
  BoxGeometry,
  CylinderGeometry,
  LatheGeometry,
  Quaternion,
  Vector2,
  Vector3,
} from 'three';
import type { BufferAttribute, BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FULL_TURN, wrapAngle } from '@core/math';
import { merged } from '../context';

export type Profile = readonly (readonly [radius: number, y: number])[];

export interface Slab {
  inner: number;
  outer: number;
  bottom: number;
  top: number;
  half: number;
}

const QUARTER = Math.PI / 2;
const UP = new Vector3(0, 1, 0);
const ROUND_SEGMENTS = 2;
const STRUT_SEGMENTS = 8;

export function hash(value: number): number {
  const wave = Math.sin(value * 12.9898 + 4.1414) * 43758.5453;
  return wave - Math.floor(wave);
}

export function lathe(profile: Profile, segments: number, from = 0, span = FULL_TURN) {
  const points = profile.map(([radius, y]) => new Vector2(radius, y));
  const geometry = new LatheGeometry(points, segments, QUARTER - from - span, span);
  const uv = geometry.getAttribute('uv');
  const position = geometry.getAttribute('position');
  for (let index = 0; index < uv.count; index += 1) {
    const azimuth = from + span * (1 - uv.getX(index));
    uv.setXY(index, azimuth / FULL_TURN, position.getY(index));
  }
  return geometry;
}

export function facets(profile: Profile, segments: number, from = 0, span = FULL_TURN) {
  return merged(
    profile.slice(1).map((point, index) => lathe([profile[index], point], segments, from, span)),
  );
}

export function wrapUv(geometry: BufferGeometry): BufferGeometry {
  const position = geometry.getAttribute('position') as BufferAttribute;
  const centre = new Box3().setFromBufferAttribute(position).getCenter(new Vector3());
  const middle = Math.atan2(centre.z, centre.x);
  const uv = geometry.getAttribute('uv');
  for (let index = 0; index < uv.count; index += 1) {
    const azimuth = Math.atan2(position.getZ(index), position.getX(index));
    uv.setXY(index, (middle + wrapAngle(azimuth - middle)) / FULL_TURN, position.getY(index));
  }
  return geometry;
}

export function slab(bounds: Slab, azimuth: number, round = 0): BufferGeometry {
  const { inner, outer, bottom, top, half } = bounds;
  const size = [outer - inner, top - bottom, 2 * half] as const;
  const geometry =
    round > 0 ? new RoundedBoxGeometry(...size, ROUND_SEGMENTS, round) : new BoxGeometry(...size);
  geometry.translate((inner + outer) / 2, (top + bottom) / 2, 0);
  return wrapUv(geometry.rotateY(-azimuth));
}

export function alongAxis(geometry: BufferGeometry, from: Vector3, to: Vector3): BufferGeometry {
  const axis = to.clone().sub(from).normalize();
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(UP, axis));
  const middle = from
    .clone()
    .add(to)
    .multiplyScalar(1 / 2);
  return geometry.translate(middle.x, middle.y, middle.z);
}

export function strut(from: Vector3, to: Vector3, radius: number): BufferGeometry {
  const length = from.distanceTo(to);
  const geometry = new CylinderGeometry(radius, radius, length, STRUT_SEGMENTS, 1, true);
  return alongAxis(geometry, from, to);
}

export function onRing(radius: number, azimuth: number, y: number): Vector3 {
  return new Vector3(radius * Math.cos(azimuth), y, radius * Math.sin(azimuth));
}
