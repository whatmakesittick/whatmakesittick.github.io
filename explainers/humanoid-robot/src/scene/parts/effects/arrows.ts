import {
  Color,
  ConeGeometry,
  CylinderGeometry,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import type { BufferGeometry, Material } from 'three';
import type { PartContext } from '../context';
import { FORCE_SCALE, RENDER_ORDER } from './constants';
import type { ArrowStyle } from './constants';

export interface ArrowDraw {
  readonly origin: Vector3;
  readonly direction: Vector3;
  readonly length: number;
  readonly tone: Color;
}

const UP = new Vector3(0, 1, 0);
const SHAFT_SIDES = 10;
const HEAD_SIDES = 16;
const HALF = 0.5;
const WHITE = new Color(1, 1, 1);
const turn = new Quaternion();
const at = new Vector3();
const size = new Vector3();
const placed = new Matrix4();

function batchMesh(geometry: BufferGeometry, material: Material, capacity: number): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, capacity);
  mesh.frustumCulled = false;
  mesh.renderOrder = RENDER_ORDER.arrow;
  for (let index = 0; index < capacity; index++) mesh.setColorAt(index, WHITE);
  mesh.count = 0;
  mesh.visible = false;
  return mesh;
}

export class ArrowBatch {
  readonly shafts: InstancedMesh;
  readonly heads: InstancedMesh;

  constructor(context: PartContext, material: Material, capacity: number) {
    const shaft = new CylinderGeometry(1, 1, 1, SHAFT_SIDES, 1, true).translate(0, HALF, 0);
    const head = new ConeGeometry(1, 1, HEAD_SIDES).translate(0, HALF, 0);
    this.shafts = batchMesh(context.tracker.track(shaft), material, capacity);
    this.heads = batchMesh(context.tracker.track(head), material, capacity);
  }

  begin(): void {
    this.shafts.count = 0;
    this.heads.count = 0;
  }

  add(arrow: ArrowDraw, style: ArrowStyle): void {
    if (arrow.length <= FORCE_SCALE.shown) return;
    const { direction, origin, length } = arrow;
    const share = Math.min(1, length / (2 * style.headLength));
    const headLength = style.headLength * share;
    turn.setFromUnitVectors(UP, direction);
    at.copy(origin);
    this.put(this.shafts, size.set(style.shaft, length - headLength, style.shaft), arrow.tone);
    at.copy(origin).addScaledVector(direction, length - headLength);
    this.put(this.heads, size.set(style.head * share, headLength, style.head * share), arrow.tone);
  }

  end(): void {
    [this.shafts, this.heads].forEach((mesh) => {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }

  private put(mesh: InstancedMesh, scale: Vector3, tone: Color): void {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    mesh.setMatrixAt(mesh.count, placed.compose(at, turn, scale));
    mesh.setColorAt(mesh.count, tone);
    mesh.count += 1;
  }
}
