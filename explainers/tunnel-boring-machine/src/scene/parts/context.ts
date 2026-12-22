import { Group, InstancedMesh } from 'three';
import type {
  BufferGeometry,
  Material,
  MeshStandardMaterial,
  Texture,
  Object3D,
  Vector3,
} from 'three';
import type { PartGroup } from '@core/scene/materials';
import type { MaterialFinish } from '@core/scene/materials';
import type { MeshContext } from '@core/scene/meshes';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SceneTextures } from '@core/scene/textures';
import type { AssemblyState, PartId } from '../../ids';

export interface PartContext extends MeshContext<MaterialGroup> {
  readonly textures: SceneTextures;
  readonly environment: Texture | null;
  readonly invalidate: () => void;
  readonly software: boolean;
}

export interface ViewInfo {
  readonly camera: Vector3;
  readonly cameraDistance: number;
}

export interface SceneUnit {
  readonly root: Object3D;
  readonly anchors: ReadonlyMap<PartId, Object3D>;
  setState(state: AssemblyState): void;
  update?(deltaSeconds: number, view: ViewInfo): boolean;
  dispose?(): void;
}

export type MaterialGroup = PartGroup<PartId>;

export function materialOf(
  context: PartContext,
  group: MaterialGroup,
  finish: MaterialFinish,
): MeshStandardMaterial {
  return context.materials.get(group, finish);
}

export function instancedOf(
  context: PartContext,
  geometry: BufferGeometry,
  material: Material,
  count: number,
): InstancedMesh {
  context.tracker.track(geometry);
  return context.tracker.track(new InstancedMesh(geometry, material, count));
}

export function namedGroup(name: string, ...children: Object3D[]): Group {
  const group = new Group();
  group.name = name;
  if (children.length > 0) group.add(...children);
  return group;
}

export function merged(geometries: readonly BufferGeometry[]): BufferGeometry {
  const parts = geometries.map((geometry) => (geometry.index ? geometry.toNonIndexed() : geometry));
  const result = mergeGeometries(parts as BufferGeometry[], false);
  geometries.forEach((geometry) => geometry.dispose());
  parts.forEach((geometry) => geometry.dispose());
  if (!result) throw new Error('merge failed: attribute sets differ');
  return result;
}
