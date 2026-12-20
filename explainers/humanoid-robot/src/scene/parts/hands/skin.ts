import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Sphere, Vector3 } from 'three';
import type { Matrix4 } from 'three';

export interface SkinSource {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly bones: Uint8Array;
}

const HAND_REACH_M = 0.24;

export function skinSource(
  geometry: BufferGeometry,
  pieceBones: readonly number[],
  pieceCounts: readonly number[],
): SkinSource {
  const positions = Float32Array.from(geometry.getAttribute('position').array);
  const normals = Float32Array.from(geometry.getAttribute('normal').array);
  geometry.dispose();
  const bones = new Uint8Array(positions.length / 3);
  let at = 0;
  pieceCounts.forEach((count, i) => {
    bones.fill(pieceBones[i], at, at + count);
    at += count;
  });
  return { positions, normals, bones };
}

export class SkinnedGeometry {
  readonly geometry = new BufferGeometry();
  private readonly source: SkinSource;
  private readonly position: BufferAttribute;
  private readonly normal: BufferAttribute;

  constructor(source: SkinSource) {
    this.source = source;
    this.position = new BufferAttribute(new Float32Array(source.positions), 3);
    this.normal = new BufferAttribute(new Float32Array(source.normals), 3);
    this.position.setUsage(DynamicDrawUsage);
    this.normal.setUsage(DynamicDrawUsage);
    this.geometry.setAttribute('position', this.position);
    this.geometry.setAttribute('normal', this.normal);
    this.geometry.boundingSphere = new Sphere(new Vector3(0, -0.08, 0), HAND_REACH_M);
  }

  get vertexCount(): number {
    return this.source.bones.length;
  }

  boneOf(vertex: number): number {
    return this.source.bones[vertex];
  }

  apply(matrices: readonly Matrix4[], inflate = 0): void {
    const { positions, normals, bones } = this.source;
    const out = this.position.array as Float32Array;
    const outNormal = this.normal.array as Float32Array;
    for (let v = 0; v < bones.length; v++) {
      const m = matrices[bones[v]].elements;
      const i = v * 3;
      const nx = normals[i];
      const ny = normals[i + 1];
      const nz = normals[i + 2];
      const x = positions[i] + nx * inflate;
      const y = positions[i + 1] + ny * inflate;
      const z = positions[i + 2] + nz * inflate;
      out[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
      out[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      out[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      outNormal[i] = m[0] * nx + m[4] * ny + m[8] * nz;
      outNormal[i + 1] = m[1] * nx + m[5] * ny + m[9] * nz;
      outNormal[i + 2] = m[2] * nx + m[6] * ny + m[10] * nz;
    }
    this.position.needsUpdate = true;
    this.normal.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
  }
}
