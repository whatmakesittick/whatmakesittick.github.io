import { InstancedMesh } from 'three';
import type { BufferGeometry, Matrix4, Object3D } from 'three';
import type { MaterialFinish, PartGroup } from '@core/scene/materials';
import type { MeshContext } from '@core/scene/meshes';
import type { SceneTextures } from '@core/scene/textures';
import type { AnchorId, AssemblyState, PartId } from '../../ids';

export type EmphasisGroup = PartGroup<PartId>;

export interface PartContext extends MeshContext<EmphasisGroup> {
  textures: SceneTextures;
}

export interface SceneModule {
  readonly root: Object3D;
  readonly labels: ReadonlyMap<PartId, Object3D>;
  readonly anchors: Partial<Record<AnchorId, Object3D>>;
  setState(state: AssemblyState): void;
  update(deltaSeconds: number, cameraDistance: number): boolean;
}

export function instanced(
  context: PartContext,
  geometry: BufferGeometry,
  group: EmphasisGroup,
  finish: MaterialFinish,
  matrices: readonly Matrix4[],
): InstancedMesh {
  const mesh = new InstancedMesh(
    context.tracker.track(geometry),
    context.materials.get(group, finish),
    matrices.length,
  );
  matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}
