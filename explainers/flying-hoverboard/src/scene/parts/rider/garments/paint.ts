import type { Material, WebGLProgramParametersWithUniforms } from 'three';
import { createGarmentPatcher, paintCall } from '@core/figure/body/garmentShader';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import { KIT } from '../finishes';
import { GLOVES } from './cut';

export const RIDER_ATTRIBUTES = {
  distances: 'riderGarments',
  extents: 'riderExtents',
  lift: 'riderLift',
} as const;

const TONES: readonly (readonly [color: string, roughness: number])[] = [
  [KIT.gloves, 0.72],
  [KIT.cuffBand, 0.6],
];

export const GARMENT_COLORS = TONES.map(([color]) => color);
const GARMENT = { gloves: 0, cuffBand: 1 } as const;
const GLSL_DIGITS = 4;

function glsl(value: number): string {
  return glslFloat(value, GLSL_DIGITS);
}

const GLOVE = 'vGarments.z';
const CUT = 'vGarments.w';

const PAINT = [
  paintCall(GARMENT.gloves, GLOVE),
  paintCall(GARMENT.cuffBand, `min(${GLOVE}, ${glsl(GLOVES.bandM)} - ${GLOVE})`),
].join('\n');

export const applyGarments = createGarmentPatcher({
  attributes: { distances: RIDER_ATTRIBUTES.distances, extents: RIDER_ATTRIBUTES.extents },
  roughness: TONES.map(([, roughness]) => roughness),
  paint: PAINT,
  cacheKey: 'riderGarments',
});

const VERTEX_HEAD = `attribute float ${RIDER_ATTRIBUTES.lift};`;
const VERTEX_BODY = `transformed += objectNormal * ${RIDER_ATTRIBUTES.lift};`;

const FRAGMENT_CUT = `if (${CUT} > 0.0) discard;`;

function inject(source: string, anchor: string, addition: string): string {
  if (!source.includes(anchor)) throw new Error(`Shader anchor missing: ${anchor}`);
  return source.replace(anchor, `${anchor}\n${addition}`);
}

function patch(shader: WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = inject(shader.vertexShader, '#include <common>', VERTEX_HEAD);
  shader.vertexShader = inject(shader.vertexShader, '#include <begin_vertex>', VERTEX_BODY);
  shader.fragmentShader = inject(
    shader.fragmentShader,
    '#include <clipping_planes_fragment>',
    FRAGMENT_CUT,
  );
}

export function applyCloth<M extends Material>(material: M): M {
  return chainShaderPatch(material, 'riderCloth', patch);
}
