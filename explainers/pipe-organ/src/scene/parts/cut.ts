import type { IUniform, Intersection, Material } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { isMesh } from '@core/scene/occlusion';
import { chainShaderPatch } from '@core/scene/shaderPatch';

export type CutMode = 'rows' | 'boards';

const OPEN_X = 1000;

const CUTS: Readonly<Record<CutMode, IUniform<number>>> = {
  rows: { value: OPEN_X },
  boards: { value: OPEN_X },
};

const VERTEX_HEAD = 'varying float vCutX;';
const VERTEX_BODY = `
vec4 cutWorld = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
cutWorld = instanceMatrix * cutWorld;
#endif
vCutX = (modelMatrix * cutWorld).x;`;
const FRAGMENT_HEAD = 'uniform float uCutX;\nvarying float vCutX;';
const FRAGMENT_BODY = 'if (vCutX > uCutX) discard;';

const modes = new WeakMap<Material, CutMode>();
const variants = new Map<CutMode, WeakMap<MaterialFinish, MaterialFinish>>([
  ['rows', new WeakMap()],
  ['boards', new WeakMap()],
]);

function after(source: string, marker: string, chunk: string): string {
  return source.replace(marker, `${marker}\n${chunk}`);
}

export function cutFinish(finish: MaterialFinish, mode: CutMode): MaterialFinish {
  const known = variants.get(mode) as WeakMap<MaterialFinish, MaterialFinish>;
  const variant = known.get(finish) ?? { ...finish };
  known.set(finish, variant);
  return variant;
}

export function applyCut<M extends Material>(material: M, mode: CutMode): M {
  if (modes.has(material)) return material;
  modes.set(material, mode);
  return chainShaderPatch(material, `organ-cut-${mode}`, (shader) => {
    shader.uniforms.uCutX = CUTS[mode];
    shader.vertexShader = after(shader.vertexShader, '#include <common>', VERTEX_HEAD);
    shader.vertexShader = after(shader.vertexShader, '#include <project_vertex>', VERTEX_BODY);
    shader.fragmentShader = after(shader.fragmentShader, '#include <common>', FRAGMENT_HEAD);
    shader.fragmentShader = after(
      shader.fragmentShader,
      '#include <clipping_planes_fragment>',
      FRAGMENT_BODY,
    );
  });
}

export function setCut(rows: number | null, boards: number | null): void {
  CUTS.rows.value = rows ?? OPEN_X;
  CUTS.boards.value = boards ?? OPEN_X;
}

export function cutX(mode: CutMode): number {
  return CUTS[mode].value;
}

export function keepsCutHit({ object, point }: Intersection): boolean {
  if (!isMesh(object) || Array.isArray(object.material)) return true;
  const mode = modes.get(object.material);
  return !mode || point.x <= CUTS[mode].value;
}
