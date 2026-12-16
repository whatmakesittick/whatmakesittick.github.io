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
import type { BuildContext } from '../context';
import { FORCES, RENDER_ORDER } from './constants';
import type { ArrowStyle, Span } from './constants';

export interface ArrowDraw {
  origin: Vector3;
  direction: Vector3;
  length: number;
  style: ArrowStyle;
  tone: Color;
  dashed: boolean;
}

const UP = new Vector3(0, 1, 0);
const SHAFT_SIDES = 12;
const HEAD_SIDES = 16;
const HALF = 0.5;
const turn = new Quaternion();
const at = new Vector3();
const size = new Vector3();
const placed = new Matrix4();
const WHITE = new Color(1, 1, 1);

export function shaftPieces(length: number, style: ArrowStyle, dashed: boolean): Span[] {
  const end = Math.max(length - style.headLength, 0);
  if (end <= 0) return [];
  if (!dashed) return [[0, end]];
  const pieces: Span[] = [];
  for (
    let from = 0;
    from < end && pieces.length < FORCES.maxDashes;
    from += FORCES.dash + FORCES.gap
  ) {
    pieces.push([from, Math.min(from + FORCES.dash, end)]);
  }
  return pieces;
}

function unit(geometry: BufferGeometry): BufferGeometry {
  return geometry.translate(0, HALF, 0);
}

function batchMesh(geometry: BufferGeometry, material: Material, capacity: number): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, capacity);
  mesh.frustumCulled = false;
  mesh.renderOrder = RENDER_ORDER.overlay;
  for (let index = 0; index < capacity; index++) mesh.setColorAt(index, WHITE);
  mesh.count = 0;
  return mesh;
}

export class ArrowBatch {
  readonly shafts: InstancedMesh;
  readonly heads: InstancedMesh;

  constructor(context: BuildContext, material: Material, shafts: number, heads: number) {
    const shaft = context.tracker.track(unit(new CylinderGeometry(1, 1, 1, SHAFT_SIDES)));
    const head = context.tracker.track(unit(new ConeGeometry(1, 1, HEAD_SIDES)));
    this.shafts = batchMesh(shaft, material, shafts);
    this.heads = batchMesh(head, material, heads);
  }

  begin(): void {
    this.shafts.count = 0;
    this.heads.count = 0;
  }

  add(arrow: ArrowDraw): void {
    if (arrow.length <= FORCES.shown) return;
    const { style, direction, origin } = arrow;
    turn.setFromUnitVectors(UP, direction);
    shaftPieces(arrow.length, style, arrow.dashed).forEach(([from, to]) => {
      at.copy(origin).addScaledVector(direction, from);
      this.put(this.shafts, size.set(style.shaft, to - from, style.shaft), arrow.tone);
    });
    const share = Math.min(1, arrow.length / style.headLength);
    at.copy(origin).addScaledVector(direction, arrow.length - style.headLength * share);
    this.put(
      this.heads,
      size.set(style.head, style.headLength, style.head).multiplyScalar(share),
      arrow.tone,
    );
  }

  end(): void {
    [this.shafts, this.heads].forEach((mesh) => {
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
