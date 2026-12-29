import type { BufferGeometry, Group, IUniform, Mesh, Object3D } from 'three';
import { FULL_TURN } from '@core/math';
import type { MaterialFinish } from '@core/scene/materials';
import type { PartId } from '../../../ids';
import { joined } from '../../geometry/solids';
import type { SkinLook } from '../../shaders/skin';
import { level } from '../context';
import type { PartContext } from '../context';
import { Skins } from '../skin';

const SLIDE_M = 3.4;

export interface Holder {
  readonly group: Group;
  readonly skins: Skins;
  readonly fade: IUniform<number>;
  readonly pivot: number;
}

export interface CutRange {
  readonly from: number;
  readonly to: number;
}

export interface OpeningPlan {
  readonly part: PartId;
  readonly finish: MaterialFinish;
  readonly look: SkinLook;
  readonly range: CutRange;
  readonly shape: (from: number, to: number) => BufferGeometry;
  readonly always?: BufferGeometry;
}

export class Opening {
  readonly body: Mesh;
  private readonly door: Mesh;
  private readonly holder: Holder;
  private readonly range: CutRange;
  private readonly closedCount: number;
  private readonly doorFade = level(1);
  private readonly insides: Object3D[] = [];

  constructor(context: PartContext, holder: Holder, plan: OpeningPlan) {
    const { part, finish, look, range, shape, always } = plan;
    const { from, to } = range;
    const kept = [shape(to, from + FULL_TURN), ...(always ? [always] : [])];
    this.closedCount = kept.reduce((sum, { index }) => sum + (index?.count ?? 0), 0);
    const place = (geometry: BufferGeometry) => geometry.translate(0, -holder.pivot, 0);
    this.holder = holder;
    this.range = range;
    this.body = holder.skins.mesh(part, place(joined([...kept, shape(from, to)])), finish, look);
    const doors = new Skins(context, this.doorFade);
    this.door = doors.mesh(part, place(shape(from, to)), finish, look);
    this.door.castShadow = false;
    holder.group.add(this.body, this.door);
  }

  addInside(...meshes: readonly Object3D[]): void {
    meshes.forEach((mesh) => {
      mesh.position.y = -this.holder.pivot;
      mesh.castShadow = false;
      this.insides.push(mesh);
      this.holder.group.add(mesh);
    });
  }

  show(open: number, shown = true): void {
    const middle = (this.range.from + this.range.to) / 2;
    const { body, door } = this;
    body.visible = shown;
    body.geometry.setDrawRange(0, open > 0 ? this.closedCount : Infinity);
    door.visible = shown && open > 0 && open < 1;
    door.position.set(Math.sin(middle) * open * SLIDE_M, 0, Math.cos(middle) * open * SLIDE_M);
    this.doorFade.value = this.holder.fade.value * (1 - open);
    this.insides.forEach((mesh) => {
      mesh.visible = shown && open > 0;
    });
  }
}
