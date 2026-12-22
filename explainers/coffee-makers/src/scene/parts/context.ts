import type { BufferGeometry, Material, MeshStandardMaterial, Object3D, Group } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { meshOf } from '@core/scene/meshes';
import type { MeshContext } from '@core/scene/meshes';
import type { SceneTextures } from '@core/scene/textures';
import type { AssemblyState, MachineId, PartId } from '../../ids';
import { FINISHES } from '../finishes';
import type { FinishName } from '../finishes';
import { mergeGeometries } from '../geometry/merge';
import { applyCut, cutFinish } from './cut';
import { applySurface } from './surfaces';

export type Look = 'plain' | 'shell' | 'glass';

export interface PartContext extends MeshContext {
  readonly textures: SceneTextures;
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
      parent.add(meshOf(this.context, merged, material));
    });
    this.pending.clear();
  }
}
