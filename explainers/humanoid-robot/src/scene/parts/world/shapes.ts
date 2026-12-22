import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Quaternion,
  TorusGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry, Material, Mesh } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MaterialFinish } from '@core/scene/materials';
import { meshOf } from '@core/scene/meshes';
import type { Point } from '../../../ids';
import { FINISH } from '../../finishes';
import type { PartContext } from '../context';

const UP = new Vector3(0, 1, 0);
const BOX_SEGMENTS = 2;
const MIN_HALF = 0.0005;
const ROD_SIDES = 12;
export const SIDES = [-1, 1] as const;

export const TONES = {
  steel: FINISH.fixtureSteel,
  orange: FINISH.hoistOrange,
  black: FINISH.satinBlack,
  yellow: FINISH.safetyYellow,
  chain: FINISH.darkSteel,
} as const;
export type Tone = keyof typeof TONES;
export type Paint = Record<Tone, BufferGeometry[]>;
const TONE_NAMES = Object.keys(TONES) as Tone[];

export function emptyPaint(): Paint {
  return { steel: [], orange: [], black: [], yellow: [], chain: [] };
}

export function block(size: Point, centre: Point, radius = 0): BufferGeometry {
  const edge = Math.min(radius, Math.min(...size) / 2 - MIN_HALF);
  const geometry =
    edge > 0
      ? new RoundedBoxGeometry(size[0], size[1], size[2], BOX_SEGMENTS, edge)
      : new BoxGeometry(...size);
  return geometry.translate(...centre);
}

export function rod(from: Point, to: Point, radius: number, sides = ROD_SIDES): BufferGeometry {
  const start = new Vector3(...from);
  const end = new Vector3(...to);
  const geometry = new CylinderGeometry(radius, radius, start.distanceTo(end), sides);
  const along = end.clone().sub(start).normalize();
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(UP, along));
  const middle = start.add(end).multiplyScalar(0.5);
  return geometry.translate(middle.x, middle.y, middle.z);
}

export function ring(
  centre: Point,
  radius: number,
  tube: number,
  turn: Point = [0, 0, 0],
): BufferGeometry {
  return new TorusGeometry(radius, tube, 6, 14)
    .rotateX(turn[0])
    .rotateY(turn[1])
    .rotateZ(turn[2])
    .translate(...centre);
}

export function merged(parts: readonly BufferGeometry[]): BufferGeometry {
  const indexed = parts.every((part) => part.getIndex());
  const ready = parts.map((part) => {
    const plain = indexed || !part.getIndex() ? part : part.toNonIndexed();
    plain.deleteAttribute('uv');
    return plain;
  });
  const result = mergeGeometries(ready, false);
  parts.forEach((part) => part.dispose());
  ready.forEach((part) => part.dispose());
  return result;
}

export function filled(
  geometry: BufferGeometry,
  name: string,
  value: readonly number[],
): BufferGeometry {
  const count = geometry.getAttribute('position').count;
  const values = new Float32Array(count * value.length);
  for (let i = 0; i < values.length; i += 1) values[i] = value[i % value.length];
  return geometry.setAttribute(name, new Float32BufferAttribute(values, value.length));
}

export function paintMeshes(
  context: PartContext,
  paint: Paint,
  material: (finish: MaterialFinish) => Material,
): Mesh[] {
  return TONE_NAMES.filter((tone) => paint[tone].length).map((tone) =>
    meshOf(context, merged(paint[tone]), material(TONES[tone])),
  );
}

export function tinted(paint: Paint): BufferGeometry {
  return merged(
    TONE_NAMES.flatMap((tone) => {
      const color = new Color(TONES[tone].color).toArray();
      return paint[tone].map((part) => filled(part, 'color', color));
    }),
  );
}
