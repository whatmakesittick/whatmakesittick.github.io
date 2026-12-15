import { Color } from 'three';
import type { Material, WebGLProgramParametersWithUniforms } from 'three';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';

const DIGITS = 3;
const ANCHOR = '#include <emissivemap_fragment>';

export const MIRROR = {
  sky: '#ffcf8a',
  horizon: '#fff3dc',
  ground: '#3a1d08',
  strength: 0.48,
  horizonSharpness: 7,
  edge: 0.35,
} as const;

function vec3(hex: string): string {
  const { r, g, b } = new Color(hex).multiplyScalar(MIRROR.strength);
  return `vec3(${[r, g, b].map((value) => glslFloat(value, DIGITS)).join(', ')})`;
}

const FRAGMENT = /* glsl */ `
vec3 mirrorView = normalize(vViewPosition);
vec3 mirrorRay = inverseTransformDirection(reflect(-mirrorView, normal), viewMatrix);
float mirrorEdge = ${glslFloat(MIRROR.edge, DIGITS)} + ${glslFloat(1 - MIRROR.edge, DIGITS)} * pow(1.0 - abs(dot(normal, mirrorView)), 2.0);
vec3 mirrorSky = mix(${vec3(MIRROR.ground)}, ${vec3(MIRROR.sky)}, smoothstep(-0.2, 0.35, mirrorRay.y));
float mirrorBand = exp(-pow(mirrorRay.y * ${glslFloat(MIRROR.horizonSharpness, DIGITS)}, 2.0));
totalEmissiveRadiance += mix(mirrorSky, ${vec3(MIRROR.horizon)}, mirrorBand) * mirrorEdge;
`;

function patch(shader: WebGLProgramParametersWithUniforms): void {
  if (!shader.fragmentShader.includes(ANCHOR)) throw new Error(`Shader anchor missing: ${ANCHOR}`);
  shader.fragmentShader = shader.fragmentShader.replace(ANCHOR, `${ANCHOR}\n${FRAGMENT}`);
}

export function applyMirror<M extends Material>(material: M): M {
  return chainShaderPatch(material, 'lensMirror', patch);
}
