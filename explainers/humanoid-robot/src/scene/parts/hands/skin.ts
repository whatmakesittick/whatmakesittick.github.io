import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Sphere, Vector3 } from 'three';
import type { Material, Matrix4 } from 'three';
import { clean, merged } from '../geometry/shapes';

export interface SkinPiece {
  readonly geometry: BufferGeometry;
  readonly bone: number;
}

export interface SkinSource {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly bones: Uint8Array;
}

export interface Skin {
  readonly geometry: BufferGeometry;
  apply(matrices: readonly Matrix4[], pose: number, inflate?: number): void;
}

const HAND_REACH_M = 0.24;
const handSurfaces = new WeakSet<Material>();

export function passLabelsThrough(material: Material): void {
  handSurfaces.add(material);
}

export function isHandSurface(material: Material): boolean {
  return handSurfaces.has(material);
}
const point = new Vector3();
const normal = new Vector3();

export function skinSource(pieces: readonly SkinPiece[]): SkinSource {
  const parts = pieces.map(({ geometry }) => clean(geometry));
  const bones = parts.flatMap((part, i) =>
    Array<number>(part.getAttribute('position').count).fill(pieces[i].bone),
  );
  const { position, normal } = merged(parts).attributes;
  return {
    positions: position.array as Float32Array,
    normals: normal.array as Float32Array,
    bones: Uint8Array.from(bones),
  };
}

export function skinned({ positions, normals, bones }: SkinSource): Skin {
  const geometry = new BufferGeometry();
  const [position, direction] = [positions, normals].map((array, i) => {
    const attribute = new BufferAttribute(array.slice(), 3).setUsage(DynamicDrawUsage);
    geometry.setAttribute(i ? 'normal' : 'position', attribute);
    return attribute;
  });
  geometry.boundingSphere = new Sphere(new Vector3(0, -0.08, 0), HAND_REACH_M);
  let skinnedPose = Number.NaN;
  let skinnedInflate = Number.NaN;
  return {
    geometry,
    apply(matrices, pose, inflate = 0) {
      if (pose === skinnedPose && inflate === skinnedInflate) return;
      skinnedPose = pose;
      skinnedInflate = inflate;
      for (let v = 0; v < bones.length; v++) {
        const m = matrices[bones[v]];
        normal.fromArray(normals, v * 3);
        point.fromArray(positions, v * 3).addScaledVector(normal, inflate);
        point.applyMatrix4(m).toArray(position.array, v * 3);
        normal.transformDirection(m).toArray(direction.array, v * 3);
      }
      position.needsUpdate = direction.needsUpdate = true;
    },
  };
}
