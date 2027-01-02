import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Quaternion,
  Shape,
  Vector2,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { QUARTER_TURN } from '@core/math';

export type Vec3 = readonly [x: number, y: number, z: number];
export type Plan = readonly [x: number, z: number];
export type ProfilePoint = readonly [across: number, up: number, v?: number];

export interface SweepFrame {
  origin: Vector3;
  across: Vector3;
  up: Vector3;
}

export interface Bevel {
  size: number;
  segments: number;
}

const KEPT_ATTRIBUTES = ['position', 'normal', 'uv'];
const UV_SIZE = 2;
const UP = new Vector3(0, 1, 0);

function prepare(geometry: BufferGeometry): BufferGeometry {
  const count = geometry.getAttribute('position').count;
  if (!geometry.index) geometry.setIndex([...Array(count).keys()]);
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
  if (!geometry.getAttribute('uv'))
    geometry.setAttribute('uv', new Float32BufferAttribute(new Float32Array(count * UV_SIZE), 2));
  Object.keys(geometry.attributes)
    .filter((name) => !KEPT_ATTRIBUTES.includes(name))
    .forEach((name) => geometry.deleteAttribute(name));
  return geometry;
}

export function merge(parts: readonly BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(parts.map(prepare));
  parts.forEach((part) => part.dispose());
  if (!merged) throw new Error('Board geometry did not merge');
  return merged;
}

export function placed(geometry: BufferGeometry, at: Vec3, yaw = 0): BufferGeometry {
  const copy = geometry.clone();
  if (yaw !== 0) copy.rotateY(yaw);
  return copy.translate(...at);
}

export function scaleUv(geometry: BufferGeometry, u: number, v: number): BufferGeometry {
  const uv = geometry.getAttribute('uv');
  for (let index = 0; index < uv.count; index += 1)
    uv.setXY(index, uv.getX(index) * u, uv.getY(index) * v);
  return geometry;
}

export function tubeBetween(
  from: Vec3,
  to: Vec3,
  radius: number,
  segments: number,
  uvTile = 0,
): BufferGeometry {
  const start = new Vector3(...from);
  const axis = new Vector3(...to).sub(start);
  const length = axis.length();
  const geometry = new CylinderGeometry(radius, radius, length, segments);
  if (uvTile > 0) scaleUv(geometry, (2 * Math.PI * radius) / uvTile, length / uvTile);
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(UP, axis.normalize()));
  const middle = start.addScaledVector(axis, length / 2);
  return geometry.translate(middle.x, middle.y, middle.z);
}

export function roundedBox(size: Vec3, centre: Vec3, radius: number, yaw = 0): BufferGeometry {
  const geometry = new RoundedBoxGeometry(...size, 1, radius);
  if (yaw !== 0) geometry.rotateY(yaw);
  return geometry.translate(...centre);
}

export function box(size: Vec3, centre: Vec3, yaw = 0): BufferGeometry {
  const geometry = new BoxGeometry(...size);
  if (yaw !== 0) geometry.rotateY(yaw);
  return geometry.translate(...centre);
}

export function lathe(
  profile: readonly ProfilePoint[],
  segments: number,
  phiStart = 0,
  phiLength = 2 * Math.PI,
): BufferGeometry {
  const points = profile.map(([radius, y]) => new Vector2(radius, y));
  return new LatheGeometry(points, segments, phiStart, phiLength);
}

function signedArea(points: readonly Plan[]): number {
  return points.reduce((sum, [x, z], index) => {
    const [nextX, nextZ] = points[(index + 1) % points.length];
    return sum + x * nextZ - nextX * z;
  }, 0);
}

export function counterClockwise(points: readonly Plan[]): Plan[] {
  return signedArea(points) >= 0 ? [...points] : [...points].reverse();
}

function edgeNormal(from: Plan, to: Plan): Plan {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const length = Math.hypot(dx, dz);
  return [dz / length, -dx / length];
}

export function offsetConvex(points: readonly Plan[], distance: number): Plan[] {
  const loop = counterClockwise(points);
  return loop.map((point, index) => {
    const previous = loop[(index + loop.length - 1) % loop.length];
    const next = loop[(index + 1) % loop.length];
    const a = edgeNormal(previous, point);
    const b = edgeNormal(point, next);
    const scale = distance / (1 + a[0] * b[0] + a[1] * b[1]);
    return [point[0] + (a[0] + b[0]) * scale, point[1] + (a[1] + b[1]) * scale];
  });
}

function filletCorner(previous: Plan, corner: Plan, next: Plan, radius: number, samples: number) {
  const toPrevious = new Vector2(previous[0] - corner[0], previous[1] - corner[1]).normalize();
  const toNext = new Vector2(next[0] - corner[0], next[1] - corner[1]).normalize();
  const half = Math.acos(Math.min(1, Math.max(-1, toPrevious.dot(toNext)))) / 2;
  const reach = radius / Math.tan(half);
  const bisector = toPrevious.clone().add(toNext).normalize();
  const centre = new Vector2(...corner).addScaledVector(bisector, radius / Math.sin(half));
  const start = new Vector2(...corner).addScaledVector(toPrevious, reach).sub(centre);
  const end = new Vector2(...corner).addScaledVector(toNext, reach).sub(centre);
  const from = Math.atan2(start.y, start.x);
  let sweep = Math.atan2(end.y, end.x) - from;
  if (sweep > Math.PI) sweep -= 2 * Math.PI;
  if (sweep < -Math.PI) sweep += 2 * Math.PI;
  return Array.from({ length: samples + 1 }, (_, step): Plan => {
    const angle = from + (sweep * step) / samples;
    return [centre.x + radius * Math.cos(angle), centre.y + radius * Math.sin(angle)];
  });
}

export function fillet(
  points: readonly Plan[],
  radii: number | readonly number[],
  samples: number,
): Plan[] {
  return points.flatMap((corner, index) => {
    const previous = points[(index + points.length - 1) % points.length];
    const next = points[(index + 1) % points.length];
    const radius = typeof radii === 'number' ? radii : radii[index];
    return filletCorner(previous, corner, next, radius, samples);
  });
}

export function planShape(outline: readonly Plan[], holes: readonly (readonly Plan[])[] = []) {
  const shape = new Shape(outline.map(([x, z]) => new Vector2(x, z)));
  holes.forEach((hole) => shape.holes.push(new Shape(hole.map(([x, z]) => new Vector2(x, z)))));
  return shape;
}

export function extrudeBevelled(
  shape: Shape,
  bottom: number,
  top: number,
  bevel: Bevel,
): BufferGeometry {
  const geometry = new ExtrudeGeometry(shape, {
    depth: top - bottom - 2 * bevel.size,
    bevelEnabled: bevel.size > 0,
    bevelThickness: bevel.size,
    bevelSize: bevel.size,
    bevelSegments: bevel.segments,
  });
  geometry.rotateX(QUARTER_TURN);
  return geometry.translate(0, top - bevel.size, 0);
}

export function loopFrames(path: readonly Plan[], up = 0): SweepFrame[] {
  const loop = counterClockwise(path);
  return loop.map((point, index) => {
    const previous = loop[(index + loop.length - 1) % loop.length];
    const next = loop[(index + 1) % loop.length];
    const a = edgeNormal(previous, point);
    const b = edgeNormal(point, next);
    const miter = new Vector2(a[0] + b[0], a[1] + b[1]);
    miter.multiplyScalar(2 / miter.lengthSq());
    return {
      origin: new Vector3(point[0], up, point[1]),
      across: new Vector3(miter.x, 0, miter.y),
      up: UP.clone(),
    };
  });
}

function frameCentre(frame: SweepFrame, profile: readonly ProfilePoint[]): Vector3 {
  const centre = frame.origin.clone();
  profile.forEach(([across, up]) =>
    centre
      .addScaledVector(frame.across, across / profile.length)
      .addScaledVector(frame.up, up / profile.length),
  );
  return centre;
}

export function sweep(
  frames: readonly SweepFrame[],
  profile: readonly ProfilePoint[],
  closedPath: boolean,
  closedProfile = true,
): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const size = profile.length;
  frames.forEach((frame, ring) =>
    profile.forEach(([across, up, v], step) => {
      const point = frame.origin
        .clone()
        .addScaledVector(frame.across, across)
        .addScaledVector(frame.up, up);
      positions.push(point.x, point.y, point.z);
      uvs.push(ring / frames.length, v ?? step / size);
    }),
  );
  const rings = closedPath ? frames.length : frames.length - 1;
  const steps = closedProfile ? size : size - 1;
  for (let ring = 0; ring < rings; ring += 1) {
    const next = (ring + 1) % frames.length;
    for (let step = 0; step < steps; step += 1) {
      const a = ring * size + step;
      const b = next * size + step;
      const c = ring * size + ((step + 1) % size);
      const d = next * size + ((step + 1) % size);
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, UV_SIZE));
  geometry.setIndex(orientOutward(indices, positions, frameCentre(frames[0], profile)));
  geometry.computeVertexNormals();
  return geometry;
}

function orientOutward(indices: number[], positions: number[], centre: Vector3): number[] {
  const vertex = (index: number) => new Vector3().fromArray(positions, indices[index] * 3);
  const a = vertex(0);
  const normal = vertex(1).sub(a).cross(vertex(2).sub(a));
  if (normal.dot(a.clone().sub(centre)) >= 0) return indices;
  const flipped = [...indices];
  for (let index = 0; index < flipped.length; index += 3)
    [flipped[index + 1], flipped[index + 2]] = [flipped[index + 2], flipped[index + 1]];
  return flipped;
}

export function roundedRectProfile(
  minAcross: number,
  maxAcross: number,
  minUp: number,
  maxUp: number,
  radius: number,
  samples: number,
): ProfilePoint[] {
  const corners: readonly [number, number, number][] = [
    [maxAcross - radius, minUp + radius, -QUARTER_TURN],
    [maxAcross - radius, maxUp - radius, 0],
    [minAcross + radius, maxUp - radius, QUARTER_TURN],
    [minAcross + radius, minUp + radius, 2 * QUARTER_TURN],
  ];
  return corners.flatMap(([across, up, start]) =>
    Array.from({ length: samples + 1 }, (_, step): ProfilePoint => {
      const angle = start + (QUARTER_TURN * step) / samples;
      return [across + radius * Math.cos(angle), up + radius * Math.sin(angle)];
    }),
  );
}
