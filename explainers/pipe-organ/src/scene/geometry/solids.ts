import {
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Quaternion,
  Shape,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box } from '@core/scene/geometry/box';

export type Point = readonly [x: number, y: number];

const UP = new Vector3(0, 1, 0);

export function slab(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
): BufferGeometry {
  return box({ minX, maxX, minY, maxY, minZ, maxZ });
}

export function merged(geometries: readonly BufferGeometry[]): BufferGeometry {
  if (geometries.length === 1) return geometries[0];
  const flat = geometries.map((geometry) =>
    geometry.index ? geometry.toNonIndexed() : geometry.clone(),
  );
  const result = mergeGeometries(flat);
  flat.forEach((geometry) => geometry.dispose());
  geometries.forEach((geometry) => geometry.dispose());
  return result;
}

export function prism(points: readonly Point[], minZ: number, maxZ: number): BufferGeometry {
  const shape = new Shape();
  points.forEach(([x, y], index) => (index === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  const geometry = new ExtrudeGeometry(shape, { depth: maxZ - minZ, bevelEnabled: false });
  return geometry.translate(0, 0, minZ);
}

export function rod(from: Vector3, to: Vector3, radius: number, segments = 8): BufferGeometry {
  const along = to.clone().sub(from);
  const geometry = new CylinderGeometry(radius, radius, along.length(), segments);
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(UP, along.normalize()));
  const middle = from.clone().add(to).multiplyScalar(0.5);
  return geometry.translate(middle.x, middle.y, middle.z);
}

export function quads(corners: readonly (readonly Vector3[])[]): BufferGeometry {
  const positions: number[] = [];
  corners.forEach(([a, b, c, d]) => {
    [a, b, c, a, c, d].forEach(({ x, y, z }) => positions.push(x, y, z));
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.computeVertexNormals();
  const uvs = new Float32Array((positions.length / 3) * 2);
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  return geometry;
}
