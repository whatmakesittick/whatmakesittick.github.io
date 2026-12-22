import { InstancedMesh, Mesh } from 'three';
import type { BufferGeometry } from 'three';
import type { MaterialFinish, PartGroup } from '@core/scene/materials';
import { finishMesh } from '@core/scene/meshes';
import type { MeshContext } from '@core/scene/meshes';
import type { SceneTextures } from '@core/scene/textures';
import type { PartId } from '../../ids';
import { FINISHES } from '../finishes';
import type { Finish } from '../finishes';
import type { Surfaces } from './surfaces';

export type EmphasisGroup = PartGroup<PartId>;

export interface PartContext extends MeshContext<EmphasisGroup> {
  textures: SceneTextures;
  surfaces: Surfaces;
}

export function partMesh(
  context: PartContext,
  geometry: BufferGeometry,
  group: EmphasisGroup,
  finish: Finish,
): Mesh {
  return finishMesh(context, geometry, group, FINISHES[finish]);
}

export function layeredMesh(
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
  finish: Finish,
  count: number,
): InstancedMesh {
  const material = context.materials.get(group, FINISHES[finish]);
  const mesh = new InstancedMesh(context.tracker.track(geometry), material, count);
  return context.tracker.track(mesh);
}
