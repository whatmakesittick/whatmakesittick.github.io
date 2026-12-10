import { Mesh } from 'three';
import type { BufferGeometry, Material, MeshStandardMaterial, Object3D, Group } from 'three';
import type { MaterialFinish, MaterialLibrary } from '@core/scene/materials';
import type { ResourceTracker } from '@core/scene/resources';
import type { SceneTextures } from '@core/scene/textures';
import type { AssemblyState, MachineId, PartId } from '../../ids';
import { FINISHES } from '../finishes';
import type { FinishName } from '../finishes';
import { mergeGeometries } from '../geometry/merge';
import { applyCut, cutFinish } from './cut';
import { applySurface } from './surfaces';

export type Look = 'plain' | 'shell' | 'glass';

export interface PartContext {
  readonly materials: MaterialLibrary;
  readonly textures: SceneTextures;
  readonly tracker: ResourceTracker;
}

export interface MachineBuild {
  readonly id: MachineId;
  readonly root: Group;
  readonly anchors: ReadonlyMap<PartId, Object3D>;
  readonly hidden: readonly Object3D[];
  setState(state: AssemblyState): void;
  setSection(open: boolean): void;
  setCloseUp(factor: number): void;
}

export function finishOf(finish: FinishName | MaterialFinish): MaterialFinish {
  return typeof finish === 'string' ? FINISHES[finish] : finish;
}

export function partMaterial(
  context: PartContext,
  group: string,
  finish: FinishName | MaterialFinish,
  look: Look = 'plain',
): MeshStandardMaterial {
  const base = finishOf(finish);
  if (look === 'plain') return applySurface(context.materials.get(group, base), base);
  return applySurface(applyCut(context.materials.get(group, cutFinish(base, look)), look), base);
}

export function registered<T extends Material>(
  context: PartContext,
  group: string,
  material: T,
): T {
  context.materials.register(group, material);
  return context.tracker.track(material);
}

export function trackedMesh(
  context: PartContext,
  geometry: BufferGeometry,
  material: Material,
): Mesh {
  return new Mesh(context.tracker.track(geometry), material);
}

export class StaticParts {
  private readonly pending = new Map<Material, BufferGeometry[]>();
  private readonly context: PartContext;

  constructor(context: PartContext) {
    this.context = context;
  }

  add(
    group: string,
    finish: FinishName | MaterialFinish,
    geometry: BufferGeometry,
    look: Look = 'shell',
  ): this {
    const material = partMaterial(this.context, group, finish, look);
    const list = this.pending.get(material) ?? [];
    list.push(geometry);
    this.pending.set(material, list);
    return this;
  }

  flush(parent: Group): void {
    this.pending.forEach((geometries, material) => {
      const merged = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries);
      if (merged !== geometries[0]) geometries.forEach((geometry) => geometry.dispose());
      parent.add(trackedMesh(this.context, merged, material));
    });
    this.pending.clear();
  }
}
