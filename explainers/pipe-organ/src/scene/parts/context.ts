import { Group, InstancedMesh, Mesh, Object3D } from 'three';
import type { BufferGeometry, Material, MeshStandardMaterial } from 'three';
import type { STRUCTURE_GROUP, UNDIMMED_GROUP } from '@core/scene/materials';
import type { MaterialFinish, MaterialLibrary } from '@core/scene/materials';
import type { ResourceTracker } from '@core/scene/resources';
import type { SceneTextures } from '@core/scene/textures';
import type { AssemblyState, PartId } from '../../ids';
import { FINISHES } from '../finishes';
import type { FinishName } from '../finishes';
import { merged } from '../geometry/solids';
import { applyCut, cutFinish } from './cut';
import type { CutMode } from './cut';

export interface PartContext {
  readonly materials: MaterialLibrary;
  readonly textures: SceneTextures;
  readonly tracker: ResourceTracker;
}

export interface SceneUnit {
  readonly root: Group;
  readonly anchors: ReadonlyMap<PartId, Object3D>;
  setState(state: AssemblyState, eased: boolean): void;
  ease?(deltaSeconds: number): boolean;
  animate?(seconds: number): void;
}

export type MaterialGroup = PartId | typeof STRUCTURE_GROUP | typeof UNDIMMED_GROUP;

export function materialOf(
  context: PartContext,
  group: MaterialGroup,
  finish: FinishName | MaterialFinish,
  cut?: CutMode,
): MeshStandardMaterial {
  const base = typeof finish === 'string' ? FINISHES[finish] : finish;
  if (!cut) return context.materials.get(group, base);
  return applyCut(context.materials.get(group, cutFinish(base, cut)), cut);
}

export function owned<M extends Material>(context: PartContext, group: string, material: M): M {
  context.materials.register(group, material);
  return context.tracker.track(material);
}

export function meshOf(context: PartContext, geometry: BufferGeometry, material: Material): Mesh {
  return new Mesh(context.tracker.track(geometry), material);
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

const pose = new Object3D();

export function setInstance(
  mesh: InstancedMesh,
  index: number,
  position: readonly [number, number, number],
  scale: readonly [number, number, number],
): void {
  pose.position.set(...position);
  pose.scale.set(...scale);
  pose.updateMatrix();
  mesh.setMatrixAt(index, pose.matrix);
}

export function commitInstances(mesh: InstancedMesh): void {
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

export function namedGroup(name: string, ...children: Object3D[]): Group {
  const group = new Group();
  group.name = name;
  if (children.length > 0) group.add(...children);
  return group;
}

export class Batch {
  private readonly pending = new Map<Material, BufferGeometry[]>();
  private readonly context: PartContext;

  constructor(context: PartContext) {
    this.context = context;
  }

  add(
    group: MaterialGroup,
    finish: FinishName | MaterialFinish,
    geometry: BufferGeometry,
    cut?: CutMode,
  ): this {
    const material = materialOf(this.context, group, finish, cut);
    const list = this.pending.get(material) ?? [];
    list.push(geometry);
    this.pending.set(material, list);
    return this;
  }

  flush(parent: Group): Group {
    this.pending.forEach((geometries, material) =>
      parent.add(meshOf(this.context, merged(geometries), material)),
    );
    this.pending.clear();
    return parent;
  }
}
