import { Mesh } from 'three';
import type { BufferGeometry, Material } from 'three';
import type { MaterialFinish, MaterialLibrary } from './materials';
import type { ResourceTracker } from './resources';

export interface MeshContext<Group extends string = string> {
  readonly materials: MaterialLibrary<Group>;
  readonly tracker: ResourceTracker;
}

export function meshOf(
  { tracker }: Pick<MeshContext, 'tracker'>,
  geometry: BufferGeometry,
  material: Material,
): Mesh {
  return new Mesh(tracker.track(geometry), material);
}

export function finishMesh<Group extends string>(
  context: MeshContext<Group>,
  geometry: BufferGeometry,
  group: NoInfer<Group>,
  finish: MaterialFinish,
): Mesh {
  return meshOf(context, geometry, context.materials.get(group, finish));
}

export function registered<M extends Material, Group extends string>(
  { materials, tracker }: MeshContext<Group>,
  group: NoInfer<Group>,
  material: M,
): M {
  materials.register(group, material);
  return tracker.track(material);
}
