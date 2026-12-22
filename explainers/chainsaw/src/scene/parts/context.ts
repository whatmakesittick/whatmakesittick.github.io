import { InstancedMesh, Mesh } from 'three';
import type { BufferGeometry, Object3D } from 'three';
import type { PartGroup } from '@core/scene/materials';
import type { MeshContext } from '@core/scene/meshes';
import { anchorAt } from '@core/scene/parts';
import type { SceneTextures } from '@core/scene/textures';
import type { AssemblyState, PartId, Point } from '../../ids';
import { FINISHES, PART_FINISHES } from '../finishes';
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
}

export function label(context: PartContext, part: PartId, parent: Object3D, point: Point): void {
  context.labels.set(part, anchorAt(parent, ...point));
}

export function partMesh(
  context: PartContext,
  geometry: BufferGeometry,
  part: PartId,
  finish: Finish = PART_FINISHES[part],
): Mesh {
  const mesh = new Mesh(
    context.tracker.track(geometry),
    context.materials.get(part, FINISHES[finish]),
  );
  mesh.name = part;
  return mesh;
}

export function addPart(
  context: PartContext,
  parent: Object3D,
  geometry: BufferGeometry,
  part: PartId,
  finish?: Finish,
): Mesh {
  const mesh = partMesh(context, geometry, part, finish);
  parent.add(mesh);
  return mesh;
}

export function instancedPart(
  context: PartContext,
  geometry: BufferGeometry,
  part: PartId,
  count: number,
  finish: Finish = PART_FINISHES[part],
): InstancedMesh {
  const material = context.materials.get(part, FINISHES[finish]);
  const mesh = new InstancedMesh(context.tracker.track(geometry), material, count);
  mesh.name = part;
  mesh.frustumCulled = false;
  return context.tracker.track(mesh);
}

export function setFronts(fronts: readonly Object3D[], cutaway: boolean): void {
  fronts.forEach((front) => {
    front.visible = !cutaway;
  });
}
