import { InstancedMesh } from 'three';
import type { BufferGeometry, Matrix4 } from 'three';
import type { MaterialFinish, PartGroup } from '@core/scene/materials';
import type { MeshContext } from '@core/scene/meshes';
import type { SceneTextures } from '@core/scene/textures';
import type { PartId } from '../../ids';
import type { BoatLooks } from '../finishes';

export type EmphasisGroup = PartGroup<PartId>;

export interface PartContext extends MeshContext<EmphasisGroup> {
  textures: SceneTextures;
  looks: BoatLooks;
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
