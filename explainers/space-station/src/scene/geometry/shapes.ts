import { BoxGeometry, CylinderGeometry, LatheGeometry, Vector2, Vector3 } from 'three';
import type { BufferGeometry } from 'three';

const SOFT_SEGMENTS = 3;
const FACE_VERTICES = (segments: number): number => (segments + 1) ** 2;

const cylinders = new Map<string, CylinderGeometry>();

export function unitCylinder(sides: number, capped: boolean, taper = 1): CylinderGeometry {
  const key = `${sides}|${capped}|${taper}`;
  let geometry = cylinders.get(key);
  if (!geometry) {
    geometry = new CylinderGeometry(taper, 1, 1, sides, 1, !capped).translate(0, 0.5, 0);
    cylinders.set(key, geometry);
  }
  return geometry;
}

function scaleFaceUvs(geometry: BufferGeometry, size: Vector3, segments: number): void {
  const uv = geometry.getAttribute('uv');
  const perFace = FACE_VERTICES(segments);
  const extents = [
    [size.z, size.y],
    [size.z, size.y],
    [size.x, size.z],
    [size.x, size.z],
    [size.x, size.y],
    [size.x, size.y],
  ];
  for (let i = 0; i < uv.count; i += 1) {
    const [u, v] = extents[Math.floor(i / perFace)];
    uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
  }
}

export function metreBox(size: Vector3): BufferGeometry {
  const geometry = new BoxGeometry(size.x, size.y, size.z);
  scaleFaceUvs(geometry, size, 1);
  return geometry;
}

export function softBox(size: Vector3, softness: number): BufferGeometry {
  const geometry = new BoxGeometry(1, 1, 1, SOFT_SEGMENTS, SOFT_SEGMENTS, SOFT_SEGMENTS);
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const radius = Math.min(softness, size.x / 2, size.y / 2, size.z / 2);
  const inner = size.clone().multiplyScalar(0.5).subScalar(radius);
  const point = new Vector3();
  const core = new Vector3();
  const half = 0.5;
  const ring = half / SOFT_SEGMENTS;
  const place = (value: number, limit: number, isFace: boolean): number => {
    if (isFace) return Math.sign(value) * (limit + radius);
    return Math.abs(value) > ring * 2
      ? Math.sign(value) * (limit + radius)
      : Math.sign(value) * limit;
  };
  for (let i = 0; i < position.count; i += 1) {
    point.fromBufferAttribute(position, i);
    const face = new Vector3().fromBufferAttribute(normal, i);
    point.set(
      place(point.x, inner.x, face.x !== 0),
      place(point.y, inner.y, face.y !== 0),
      place(point.z, inner.z, face.z !== 0),
    );
    core.copy(point).clamp(inner.clone().negate(), inner);
    point.sub(core).normalize();
    normal.setXYZ(i, point.x, point.y, point.z);
    point.multiplyScalar(radius).add(core);
    position.setXYZ(i, point.x, point.y, point.z);
  }
  scaleFaceUvs(geometry, size, SOFT_SEGMENTS);
  return geometry;
}

export type Profile = readonly (readonly [along: number, radius: number])[];

export function lathe(
  profile: Profile,
  segments: number,
  start = 0,
  arc = Math.PI * 2,
): BufferGeometry {
  return new LatheGeometry(
    profile.map(([along, radius]) => new Vector2(radius, along)),
    segments,
    start,
    arc,
  );
}
