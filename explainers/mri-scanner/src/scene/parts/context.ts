import { InstancedMesh } from 'three';
import type { BufferGeometry, Matrix4, Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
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

export function mergeParts(parts: readonly BufferGeometry[]): BufferGeometry {
  if (parts.length === 1) return parts[0];
  const prepared = parts.map((part) => (part.index ? part.toNonIndexed() : part));
  const names = Object.keys(prepared[0].attributes).filter((name) =>
    prepared.every((part) => part.getAttribute(name) !== undefined),
  );
  prepared.forEach((part) =>
    Object.keys(part.attributes)
      .filter((name) => !names.includes(name))
      .forEach((name) => part.deleteAttribute(name)),
  );
  const merged = mergeGeometries(prepared);
  new Set([...parts, ...prepared]).forEach((part) => part.dispose());
  if (!merged) throw new Error('Could not merge the part geometries');
  return merged;
}
