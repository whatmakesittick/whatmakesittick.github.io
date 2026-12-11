import { IcosahedronGeometry, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import type { BufferGeometry, Material, Object3D } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import type { PartId } from '../../../ids';
import type { FinishName } from '../../finishes';
import { partMaterial } from '../context';
import type { PartContext } from '../context';

const SPHERE_DETAIL = 1;
const matrix = new Matrix4();
const position = new Vector3();
const scale = new Vector3();
const rotation = new Quaternion();
const registry = new WeakMap<Object3D, FarHidden>();

interface FarHidden {
  setShown(shown: boolean): void;
}

export function hideWhenFar(object: Object3D, owner: FarHidden): void {
  registry.set(object, owner);
}

export function dropletGeometry(): BufferGeometry {
  return new IcosahedronGeometry(1, SPHERE_DETAIL);
}

export class Droplets {
  readonly mesh: InstancedMesh;
  private count = 0;
  private shown = true;

  constructor(
    context: PartContext,
    part: PartId,
    finish: FinishName | MaterialFinish,
    capacity: number,
    geometry: BufferGeometry = dropletGeometry(),
  ) {
    const material: Material = partMaterial(context, part, finish);
    this.mesh = new InstancedMesh(context.tracker.track(geometry), material, capacity);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    hideWhenFar(this.mesh, this);
  }

  setShown(shown: boolean): void {
    this.shown = shown;
    this.mesh.visible = shown && this.count > 0;
  }

  begin(): this {
    this.count = 0;
    return this;
  }

  add(x: number, y: number, z: number, sx: number, sy = sx, sz = sx): this {
    if (this.count >= this.mesh.instanceMatrix.count) return this;
    matrix.compose(position.set(x, y, z), rotation, scale.set(sx, sy, sz));
    this.mesh.setMatrixAt(this.count, matrix);
    this.count += 1;
    return this;
  }

  end(): void {
    this.mesh.count = this.count;
    this.mesh.visible = this.shown && this.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export function showDroplets(root: Object3D, shown: boolean): void {
  root.traverse((object) => registry.get(object)?.setShown(shown));
}
