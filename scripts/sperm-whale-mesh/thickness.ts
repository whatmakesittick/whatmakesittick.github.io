import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { vertexNormals } from './measure.ts';

const AXES = 3;
const START_OFFSET_M = 0.002;
const MISS_M = 9;

export function inwardThickness(positions: Float32Array, indices: Uint32Array): Float32Array {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, AXES));
  geometry.setIndex(new BufferAttribute(indices, 1));
  const tree = new MeshBVH(geometry);
  const normals = vertexNormals(positions, indices);
  const out = new Float32Array(positions.length / AXES);
  const ray = new Ray();
  const origin = new Vector3();
  const inward = new Vector3();
  for (let v = 0; v < out.length; v++) {
    inward.set(-normals[v * AXES], -normals[v * AXES + 1], -normals[v * AXES + 2]);
    origin.fromArray(positions, v * AXES).addScaledVector(inward, START_OFFSET_M);
    ray.set(origin, inward);
    out[v] = tree.raycastFirst(ray, DoubleSide)?.distance ?? MISS_M;
  }
  return out;
}
