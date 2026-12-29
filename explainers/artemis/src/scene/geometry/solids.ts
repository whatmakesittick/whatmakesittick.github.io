import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Quaternion,
  TubeGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FULL_TURN } from '@core/math';
import type { Point } from '../../ids';

export type Ring = readonly [along: number, radius: number];
export type Profile = readonly Ring[];

export interface Sweep {
  readonly from?: number;
  readonly to?: number;
  readonly segments?: number;
  readonly inside?: boolean;
  readonly map?: readonly [bottom: number, top: number];
  readonly crease?: number;
}

const AXES = 3;
const PLANE = 2;
const UP = new Vector3(0, 1, 0);
const DEFAULT_SEGMENTS = 64;
const DEFAULT_CREASE = 0.5;
const HALF = 0.5;

type Flat = readonly [x: number, y: number];

function edgeNormals(profile: Profile, crease: number): readonly (readonly [Flat, Flat])[] {
  const flats = profile.slice(1).map(([along, radius], index): Flat => {
    const [before, wide] = profile[index];
    const [rise, grow] = [along - before, radius - wide];
    const length = Math.hypot(rise, grow) || 1;
    return [rise / length, -grow / length];
  });
  const shared = (a: Flat, b: Flat): Flat => {
    const sum: Flat = [a[0] + b[0], a[1] + b[1]];
    const length = Math.hypot(...sum) || 1;
    return [sum[0] / length, sum[1] / length];
  };
  const smooth = (a: Flat, b: Flat) => a[0] * b[0] + a[1] * b[1] > Math.cos(crease);
  return flats.map((flat, index) => {
    const before = flats[index - 1];
    const after = flats[index + 1];
    return [
      before && smooth(before, flat) ? shared(before, flat) : flat,
      after && smooth(flat, after) ? shared(flat, after) : flat,
    ] as const;
  });
}

export function lathe(profile: Profile, sweep: Sweep = {}): BufferGeometry {
  const { from = -Math.PI, to = Math.PI, inside = false, crease = DEFAULT_CREASE } = sweep;
  const segments = Math.max(
    1,
    Math.round(((sweep.segments ?? DEFAULT_SEGMENTS) * (to - from)) / FULL_TURN),
  );
  const [bottom, top] = sweep.map ?? [profile[0][0], profile[profile.length - 1][0]];
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const facing = inside ? -1 : 1;
  edgeNormals(profile, crease).forEach((ends, edge) => {
    const start = positions.length / AXES;
    ends.forEach(([outward, upward], end) => {
      const [along, radius] = profile[edge + end];
      for (let step = 0; step <= segments; step += 1) {
        const turn = from + ((to - from) * step) / segments;
        const [sine, cosine] = [Math.sin(turn), Math.cos(turn)];
        positions.push(radius * sine, along, radius * cosine);
        normals.push(facing * outward * sine, facing * upward, facing * outward * cosine);
        uvs.push(turn / FULL_TURN + HALF, (along - bottom) / (top - bottom));
      }
    });
    for (let step = 0; step < segments; step += 1) {
      const a = start + step;
      const c = a + segments + 1;
      if (inside) index.push(a, c, a + 1, a + 1, c, c + 1);
      else index.push(a, a + 1, c, a + 1, c + 1, c);
    }
  });
  return geometryOf(positions, normals, uvs, index);
}

export function geometryOf(
  positions: readonly number[],
  normals: readonly number[],
  uvs: readonly number[],
  index: number[],
): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), AXES));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), AXES));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), PLANE));
  geometry.setIndex(index);
  return geometry;
}

export function cutFace(
  outer: Profile,
  inner: Profile,
  turn: number,
  facing: 1 | -1,
): BufferGeometry {
  const [sine, cosine] = [Math.sin(turn), Math.cos(turn)];
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  outer.forEach(([along, radius], row) => {
    const [deepAlong, deep] = inner[row];
    positions.push(radius * sine, along, radius * cosine, deep * sine, deepAlong, deep * cosine);
    for (let side = 0; side < PLANE; side += 1) {
      normals.push(facing * cosine, 0, -facing * sine);
      uvs.push(side, along);
    }
    if (row === 0) return;
    const at = row * PLANE;
    const [a, b, c, d] = [at - PLANE, at - 1, at, at + 1];
    if (facing > 0) index.push(a, b, c, b, d, c);
    else index.push(a, c, b, b, c, d);
  });
  return geometryOf(positions, normals, uvs, index);
}

export function tinted(geometry: BufferGeometry, color: string): BufferGeometry {
  const { count } = geometry.getAttribute('position');
  const tone = new Color(color);
  const colors = new Float32Array(count * AXES);
  for (let at = 0; at < count; at += 1) tone.toArray(colors, at * AXES);
  geometry.setAttribute('color', new BufferAttribute(colors, AXES));
  return geometry;
}

export function joined(parts: readonly BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries([...parts]);
  parts.forEach((part) => part.dispose());
  return merged;
}

export function box([x, y, z]: Point, [wide, tall, deep]: Point): BufferGeometry {
  return new BoxGeometry(wide, tall, deep).translate(x, y, z);
}

export function rod(
  from: Point,
  to: Point,
  radius: number,
  sides = 6,
  tip = radius,
): BufferGeometry {
  const start = new Vector3(...from);
  const along = new Vector3(...to).sub(start);
  const geometry = new CylinderGeometry(tip, radius, along.length(), sides);
  geometry.translate(0, along.length() / 2, 0);
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(UP, along.clone().normalize()));
  return geometry.translate(...from);
}

export function beam(from: Point, to: Point, wide: number, deep = wide): BufferGeometry {
  const start = new Vector3(...from);
  const along = new Vector3(...to).sub(start);
  const geometry = new BoxGeometry(wide, along.length(), deep);
  geometry.translate(0, along.length() / 2, 0);
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(UP, along.clone().normalize()));
  return geometry.translate(...from);
}

export function pipe(
  through: readonly Point[],
  radius: number,
  steps: number,
  sides = 10,
): BufferGeometry {
  const curve = new CatmullRomCurve3(
    through.map((point) => new Vector3(...point)),
    false,
    'centripetal',
  );
  return new TubeGeometry(curve, steps, radius, sides);
}

export function around(radius: number, turn: number, along: number): Point {
  return [radius * Math.sin(turn), along, radius * Math.cos(turn)];
}

export function shifted(profile: Profile, along: number): Profile {
  return profile.map(([at, radius]) => [at + along, radius] as const);
}
