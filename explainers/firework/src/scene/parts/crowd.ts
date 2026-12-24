import { InstancedMesh, Matrix4 } from 'three';
import type { BufferGeometry, Material } from 'three';
import type { PartContext } from './context';

const UNMOVED = new Matrix4();

export function crowd(
  { tracker }: PartContext,
  geometry: BufferGeometry,
  material: Material,
  count: number,
): InstancedMesh {
  const mesh = tracker.track(new InstancedMesh(tracker.track(geometry), material, count));
  for (let index = 0; index < count; index += 1) mesh.setMatrixAt(index, UNMOVED);
  mesh.frustumCulled = false;
  return mesh;
}
