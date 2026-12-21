import { Color, ConeGeometry, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import type { BufferGeometry, Material } from 'three';
import type { PartContext } from '../context';
import { overlay, unitShaft } from './constants';

export interface ArrowBatch {
  readonly meshes: readonly InstancedMesh[];
  begin(size: number): void;
  add(origin: Vector3, direction: Vector3, length: number, tone: Color): void;
  end(): void;
}

const ARROW_ORDER = 22;
const SHAFT_PER_M = 0.0021;
const HEAD_PER_M = 0.0068;
const HEAD_LENGTH_PER_M = 0.022;
const SHOWN_M = 0.002;
const UP = new Vector3(0, 1, 0);
const SHAFT_SIDES = 10;
const HEAD_SIDES = 16;
const WHITE = new Color(1, 1, 1);
const turn = new Quaternion();
const at = new Vector3();
const size = new Vector3();
const placed = new Matrix4();

export function arrowBatch(
  context: PartContext,
  material: Material,
  capacity: number,
  bold: number,
): ArrowBatch {
  const batchMesh = (geometry: BufferGeometry) => {
    const mesh = new InstancedMesh(context.tracker.track(geometry), material, capacity);
    mesh.setColorAt(0, WHITE);
    mesh.count = 0;
    mesh.visible = false;
    return overlay(mesh, ARROW_ORDER);
  };
  const shafts = batchMesh(unitShaft(SHAFT_SIDES));
  const heads = batchMesh(new ConeGeometry(1, 1, HEAD_SIDES).translate(0, 0.5, 0));
  const meshes = [shafts, heads];
  let scale = 0;
  const put = (mesh: InstancedMesh, tone: Color) => {
    mesh.setMatrixAt(mesh.count, placed.compose(at, turn, size));
    mesh.setColorAt(mesh.count, tone);
    mesh.count += 1;
  };
  return {
    meshes,
    begin(viewSize) {
      scale = viewSize * bold;
      meshes.forEach((mesh) => (mesh.count = 0));
    },
    add(origin, direction, length, tone) {
      if (length <= SHOWN_M) return;
      const shaft = SHAFT_PER_M * scale;
      const head = HEAD_PER_M * scale;
      const fullHead = HEAD_LENGTH_PER_M * scale;
      const share = Math.min(1, length / (2 * fullHead));
      const headLength = fullHead * share;
      turn.setFromUnitVectors(UP, direction);
      at.copy(origin);
      size.set(shaft, length - headLength, shaft);
      put(shafts, tone);
      at.addScaledVector(direction, length - headLength);
      size.set(head * share, headLength, head * share);
      put(heads, tone);
    },
    end() {
      meshes.forEach((mesh) => {
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor!.needsUpdate = true;
      });
    },
  };
}
