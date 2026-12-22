import { Mesh, MeshBasicMaterial, ShaderMaterial } from 'three';
import type { Object3D } from 'three';

type Uniform<T> = { value: T };

export interface PairFade {
  set(share: number): void;
}

function uniform<T>(material: unknown, name: string): Uniform<T> | undefined {
  return material instanceof ShaderMaterial
    ? (material.uniforms[name] as Uniform<T> | undefined)
    : undefined;
}

export function pairFade(objects: readonly Object3D[]): PairFade {
  const meshes = objects.filter((object): object is Mesh => object instanceof Mesh);
  const spans = meshes.flatMap(({ material }) => uniform<number[]>(material, 'uSpan') ?? []);
  const burns = meshes.flatMap(({ material }) => uniform<number>(material, 'uAlpha') ?? []);
  const heads = meshes.filter(({ material }) => material instanceof MeshBasicMaterial);
  return {
    set(share) {
      spans.forEach((span) => {
        const [from, to] = span.value;
        span.value = [to - (to - from) * share, to];
      });
      burns.forEach((burn) => (burn.value *= share));
      heads.forEach((head) => head.scale.setScalar(Math.max(share, Number.EPSILON)));
      meshes.forEach((mesh) => {
        const lit = uniform<number>(mesh.material, 'uAlpha')?.value ?? 1;
        mesh.visible = share > 0 && lit > 0;
      });
    },
  };
}
