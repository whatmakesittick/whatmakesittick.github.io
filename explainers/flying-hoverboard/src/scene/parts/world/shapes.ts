import { BufferAttribute, Color, CylinderGeometry, Mesh, Quaternion, Vector3 } from 'three';
import type { BufferGeometry, ColorRepresentation, Material } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box } from '@core/scene/geometry/box';
import type { ResourceTracker } from '@core/scene/resources';
import type { Span } from './site';

export type Triple = readonly [number, number, number];

const CYLINDER_SIDES = 10;
const UP = new Vector3(0, 1, 0);

export function widen([from, to]: Span, by: number): Span {
  return [from - by, to + by];
}

export function slab(x: Span, y: Span, z: Span): BufferGeometry {
  return box({ minX: x[0], maxX: x[1], minY: y[0], maxY: y[1], minZ: z[0], maxZ: z[1] });
}

export function post(
  x: number,
  z: number,
  y: Span,
  radius: number,
  sides = CYLINDER_SIDES,
): BufferGeometry {
  const geometry = new CylinderGeometry(radius, radius, y[1] - y[0], sides);
  geometry.translate(x, (y[0] + y[1]) / 2, z);
  return geometry;
}

export function bar(
  from: Triple,
  to: Triple,
  radius: number,
  sides = CYLINDER_SIDES,
): BufferGeometry {
  const start = new Vector3(...from);
  const direction = new Vector3(...to).sub(start);
  const geometry = new CylinderGeometry(radius, radius, direction.length(), sides, 1, true);
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(UP, direction.clone().normalize()));
  geometry.translate(...start.addScaledVector(direction, 0.5).toArray());
  return geometry;
}

export function metreUvs(geometry: BufferGeometry, tile: number): BufferGeometry {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uvs = new Float32Array(position.count * 2);
  for (let index = 0; index < position.count; index += 1) {
    const [x, y, z] = [position.getX(index), position.getY(index), position.getZ(index)];
    const [nx, ny] = [Math.abs(normal.getX(index)), Math.abs(normal.getY(index))];
    const nz = Math.abs(normal.getZ(index));
    const uv = ny >= nx && ny >= nz ? [x, z] : nx >= nz ? [z, y] : [x, y];
    uvs.set([uv[0] / tile, uv[1] / tile], index * 2);
  }
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  return geometry;
}

export function tinted(geometry: BufferGeometry, tint: ColorRepresentation): BufferGeometry {
  const colour = new Color(tint);
  const count = geometry.getAttribute('position').count;
  const colours = new Float32Array(count * 3);
  for (let index = 0; index < count; index += 1) colour.toArray(colours, index * 3);
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  return geometry;
}

export function merged(parts: readonly BufferGeometry[]): BufferGeometry {
  const flat = parts.map((part) => (part.index ? part.toNonIndexed() : part));
  const names = Object.keys(flat[0].attributes).filter((name) =>
    flat.every((part) => part.getAttribute(name)),
  );
  flat.forEach((part) =>
    Object.keys(part.attributes).forEach((name) => {
      if (!names.includes(name)) part.deleteAttribute(name);
    }),
  );
  const geometry = mergeGeometries(flat);
  parts.forEach((part) => part.dispose());
  flat.forEach((part) => part.dispose());
  return geometry;
}

export function meshOf(
  tracker: ResourceTracker,
  name: string,
  parts: readonly BufferGeometry[],
  material: Material,
): Mesh {
  const mesh = new Mesh(tracker.track(merged(parts)), material);
  mesh.name = name;
  return mesh;
}

export interface RailSpec {
  height: number;
  mid: number;
  radius: number;
  spacing: number;
}

const RAIL_SIDES = 6;
const MID_RAIL = 0.8;

export function steps(from: number, to: number, spacing: number): number[] {
  const count = Math.max(1, Math.round(Math.abs(to - from) / spacing));
  return Array.from({ length: count + 1 }, (_, index) => from + ((to - from) * index) / count);
}

export function railRun(from: Triple, to: Triple, rail: RailSpec): BufferGeometry[] {
  const { height, mid, radius, spacing } = rail;
  const at = (share: number, y: number): Triple => [
    from[0] + (to[0] - from[0]) * share,
    y,
    from[2] + (to[2] - from[2]) * share,
  ];
  const length = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const posts = steps(0, 1, spacing / length).map((share) => {
    const [x, , z] = at(share, 0);
    return post(x, z, [from[1], from[1] + height], radius, RAIL_SIDES);
  });
  return [
    ...posts,
    bar(at(0, from[1] + height), at(1, from[1] + height), radius, RAIL_SIDES),
    bar(at(0, from[1] + mid), at(1, from[1] + mid), radius * MID_RAIL, RAIL_SIDES),
  ];
}
