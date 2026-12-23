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
import { meshOf } from '@core/scene/meshes';
import type { MeshContext } from '@core/scene/meshes';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SceneTextures } from '@core/scene/textures';
import type { AssemblyState, PartId } from '../../ids';

export interface PartContext extends MeshContext<MaterialGroup> {
  readonly textures: SceneTextures;
  readonly environment: Texture;
  readonly invalidate: () => void;
}

export interface ViewInfo {
  readonly camera: Vector3;
  readonly seconds: number;
  readonly playing: boolean;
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

export class Batch {
  private readonly pending = new Map<Material, BufferGeometry[]>();
  private readonly context: PartContext;

  constructor(context: PartContext) {
    this.context = context;
  }

  add(group: MaterialGroup, finish: MaterialFinish, geometry: BufferGeometry): this {
    return this.addWith(materialOf(this.context, group, finish), geometry);
  }

  addWith(material: Material, geometry: BufferGeometry): this {
    const list = this.pending.get(material) ?? [];
    list.push(geometry);
    this.pending.set(material, list);
    return this;
  }

  flush(parent: Object3D): Object3D {
    this.pending.forEach((geometries, material) =>
      parent.add(meshOf(this.context, merged(geometries), material)),
    );
    this.pending.clear();
    return parent;
  }
}
