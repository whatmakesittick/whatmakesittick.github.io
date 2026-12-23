import { InstancedMesh, Mesh } from 'three';
import type { BufferGeometry } from 'three';
import type { MaterialFinish, STRUCTURE_GROUP } from '@core/scene/materials';
import type { MeshContext } from '@core/scene/meshes';
import type { SceneTextures } from '@core/scene/textures';
import type { PartId } from '../../ids';

export type EmphasisGroup = PartId | typeof STRUCTURE_GROUP;

export interface PartContext extends MeshContext<EmphasisGroup> {
  readonly textures: SceneTextures;
}

export function surfacedMesh(
  context: PartContext,
  geometry: BufferGeometry,
  group: EmphasisGroup,
  finishes: readonly MaterialFinish[],
): Mesh {
  const materials = finishes.map((finish) => context.materials.get(group, finish));
  return new Mesh(context.tracker.track(geometry), materials);
}

export function instancedMesh(
  context: PartContext,
  geometry: BufferGeometry,
  group: EmphasisGroup,
  finish: MaterialFinish,
  count: number,
): InstancedMesh {
  const material = context.materials.get(group, finish);
  return context.tracker.track(new InstancedMesh(context.tracker.track(geometry), material, count));
}
