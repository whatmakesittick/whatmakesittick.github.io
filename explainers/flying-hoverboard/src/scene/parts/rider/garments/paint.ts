import type { Material, WebGLProgramParametersWithUniforms } from 'three';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import { LINER_M } from './cut';

export const RIDER_GARMENTS = 'riderGarments';
const GLSL_DIGITS = 4;

const VERTEX_HEAD = `attribute vec4 ${RIDER_GARMENTS};\nvarying float vRiderCut;`;
const VERTEX_BODY = `vRiderCut = ${RIDER_GARMENTS}.w;
transformed += objectNormal * ${glslFloat(LINER_M, GLSL_DIGITS)};`;
const FRAGMENT_HEAD = 'varying float vRiderCut;';
const FRAGMENT_CUT = 'if (vRiderCut > 0.0) discard;';

function inject(source: string, anchor: string, addition: string): string {
  if (!source.includes(anchor)) throw new Error(`Shader anchor missing: ${anchor}`);
  return source.replace(anchor, `${anchor}\n${addition}`);
}

function patch(shader: WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = inject(shader.vertexShader, '#include <common>', VERTEX_HEAD);
  shader.vertexShader = inject(shader.vertexShader, '#include <begin_vertex>', VERTEX_BODY);
  shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', FRAGMENT_HEAD);
  shader.fragmentShader = inject(
    shader.fragmentShader,
    '#include <clipping_planes_fragment>',
    FRAGMENT_CUT,
  );
}

export function applyCloth<M extends Material>(material: M): M {
  return chainShaderPatch(material, 'riderCloth', patch);
}
