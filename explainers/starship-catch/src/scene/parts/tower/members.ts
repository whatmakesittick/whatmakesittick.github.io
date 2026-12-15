import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import type { BufferGeometry, InstancedMesh, Material } from 'three';
import { instancedOf, merged } from '../context';
import type { PartContext } from '../context';

export type Vec = readonly [number, number, number];

const UP = new Vector3(0, 1, 0);
const TUBE_SEGMENTS = 12;
const HASH = { a: 12.9898, b: 43758.5453 } as const;

function shade(index: number, jitter: number): number {
  const noise = Math.sin(index * HASH.a) * HASH.b;
  return 1 - jitter * (noise - Math.floor(noise));
}

export function unitBox(): BufferGeometry {
  return new BoxGeometry().translate(0, 0.5, 0);
}

export function unitTube(segments = TUBE_SEGMENTS, open = true): BufferGeometry {
  return new CylinderGeometry(0.5, 0.5, 1, segments, 1, open).translate(0, 0.5, 0);
}

export function tinted(geometry: BufferGeometry, hex: string): BufferGeometry {
  const { r, g, b } = new Color(hex);
  const count = geometry.attributes.position.count;
  const colors = Array.from({ length: count }, () => [r, g, b]).flat();
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

export function barMatrix(from: Vec, to: Vec, width: number, depth = width): Matrix4 {
  const start = new Vector3(...from);
  const along = new Vector3(...to).sub(start);
  const turn = new Quaternion().setFromUnitVectors(UP, along.clone().normalize());
  return new Matrix4().compose(start, turn, new Vector3(width, along.length(), depth));
}

export class Members {
  readonly list: Matrix4[] = [];

  bar(from: Vec, to: Vec, width: number, depth = width): this {
    this.list.push(barMatrix(from, to, width, depth));
    return this;
  }

  slab(a: Vec, b: Vec): this {
    const [minX, minY, minZ] = a.map((value, axis) => Math.min(value, b[axis]));
    const [maxX, maxY, maxZ] = a.map((value, axis) => Math.max(value, b[axis]));
    const centre = new Vector3((minX + maxX) / 2, minY, (minZ + maxZ) / 2);
    const size = new Vector3(maxX - minX, maxY - minY, maxZ - minZ);
    this.list.push(new Matrix4().compose(centre, new Quaternion(), size));
    return this;
  }

  turned(centre: Vec, size: Vec, yaw: number): this {
    const turn = new Quaternion().setFromAxisAngle(UP, yaw);
    this.list.push(new Matrix4().compose(new Vector3(...centre), turn, new Vector3(...size)));
    return this;
  }

  instanced(
    context: PartContext,
    unit: BufferGeometry,
    material: Material,
    jitter = 0,
  ): InstancedMesh {
    const mesh = instancedOf(context, unit, material, this.list.length);
    const tint = new Color();
    this.list.forEach((matrix, index) => {
      mesh.setMatrixAt(index, matrix);
      if (jitter > 0) mesh.setColorAt(index, tint.setScalar(shade(index, jitter)));
    });
    return mesh;
  }

  merge(unit: BufferGeometry): BufferGeometry {
    const result = merged(this.list.map((matrix) => unit.clone().applyMatrix4(matrix)));
    unit.dispose();
    return result;
  }
}
