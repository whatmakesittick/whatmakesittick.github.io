import { InstancedMesh, Mesh } from 'three';
import type { BufferGeometry, Material, MeshStandardMaterial, Object3D } from 'three';
import type { MaterialFinish, PartGroup } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import type { MeshContext } from '@core/scene/meshes';
import { anchorAt } from '@core/scene/parts';
import type { SceneTextures } from '@core/scene/textures';
import type { AssemblyState, PartId, Point } from '../../ids';
import { FINISHES } from '../finishes';
import type { Finish } from '../finishes';

export type EmphasisGroup = PartGroup<PartId>;

export interface PartContext extends MeshContext<EmphasisGroup> {
  readonly textures: SceneTextures;
  readonly labels: Map<PartId, Object3D>;
}

export interface Section {
  readonly root: Object3D;
  setState(state: AssemblyState): void;
  update?(deltaSeconds: number): boolean;
  refresh?(): void;
}

export function label(
  context: PartContext,
  part: PartId,
  parent: Object3D,
  point: Point,
): Object3D {
  const anchor = anchorAt(parent, ...point);
  anchor.name = `${part}Label`;
  context.labels.set(part, anchor);
  return anchor;
}

export function material(
  context: PartContext,
  group: EmphasisGroup,
  finish: Finish | MaterialFinish,
): MeshStandardMaterial {
  return context.materials.get(group, typeof finish === 'string' ? FINISHES[finish] : finish);
}

export function addMesh(
  context: PartContext,
  parent: Object3D,
  geometry: BufferGeometry,
  group: EmphasisGroup,
  finish: Finish | MaterialFinish,
): Mesh {
  const mesh = new Mesh(context.tracker.track(geometry), material(context, group, finish));
  mesh.name = group;
  parent.add(mesh);
  return mesh;
}

export function addShaded(
  context: PartContext,
  parent: Object3D,
  geometry: BufferGeometry,
  group: EmphasisGroup,
  shader: Material,
): Mesh {
  const mesh = new Mesh(context.tracker.track(geometry), registered(context, group, shader));
  mesh.name = group;
  parent.add(mesh);
  return mesh;
}

export function instanced(
  context: PartContext,
  parent: Object3D,
  geometry: BufferGeometry,
  group: EmphasisGroup,
  finish: Finish | MaterialFinish,
  count: number,
): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material(context, group, finish), count);
  mesh.name = group;
  mesh.frustumCulled = false;
  mesh.count = 0;
  parent.add(mesh);
  return context.tracker.track(mesh);
}
