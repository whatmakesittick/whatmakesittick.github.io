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
  [KIT.trousers, 0.88],
  [KIT.jacket, 0.8],
  [KIT.zip, 0.6],
  [KIT.gloves, 0.72],
  [KIT.cuffBand, 0.6],
];

export const GARMENT_COLORS = TONES.map(([color]) => color);
const GARMENT = { trousers: 0, jacket: 1, zip: 2, gloves: 3, cuffBand: 4 } as const;
const FOLD = { depthM: 0.0035, shade: 0.22 } as const;
const GLSL_DIGITS = 4;

function glsl(value: number): string {
  return glslFloat(value, GLSL_DIGITS);
}

const JACKET = 'vGarments.x';
const TROUSERS = 'vGarments.y';
const GLOVE = 'vGarments.z';
const CUT = 'vGarments.w';
const ZIP = 'vGarmentExtents.x';
const FOLD_PHASE = 'vGarmentExtents.z';
const FOLD_AMOUNT = 'vGarmentExtents.w';

const PAINT = [
  paintCall(GARMENT.trousers, TROUSERS),
  paintCall(GARMENT.jacket, JACKET),
  paintCall(GARMENT.zip, `min(${JACKET}, ${ZIP})`),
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

const FRAGMENT_HEAD = /* glsl */ `
float riderCloth() {
  return max(garmentCover(${JACKET}), garmentCover(${TROUSERS})) * (1.0 - garmentCover(${GLOVE}));
}
float riderFold() {
  return ${FOLD_AMOUNT} * riderCloth() * sin(${FOLD_PHASE});
}
vec3 riderFoldNormal(vec3 position, vec3 normal, float height) {
  vec3 dx = dFdx(position);
  vec3 dy = dFdy(position);
  vec3 r1 = cross(dy, normal);
  vec3 r2 = cross(normal, dx);
  float det = dot(dx, r1);
  vec3 grad = sign(det) * (dFdx(height) * r1 + dFdy(height) * r2);
  return normalize(abs(det) * normal - grad);
}
`;

const FRAGMENT_CUT = `if (${CUT} > 0.0) discard;`;

const FRAGMENT_SHADE = /* glsl */ `
diffuseColor.rgb *= 1.0 - ${glsl(FOLD.shade)} * ${FOLD_AMOUNT} * riderCloth() * (0.5 - 0.5 * sin(${FOLD_PHASE}));
`;

const FRAGMENT_NORMAL = /* glsl */ `
normal = riderFoldNormal(-vViewPosition, normal, ${glsl(FOLD.depthM)} * riderFold());
`;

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
  shader.fragmentShader = inject(
    shader.fragmentShader,
    '#include <color_fragment>',
    FRAGMENT_SHADE,
  );
  shader.fragmentShader = inject(
    shader.fragmentShader,
    '#include <normal_fragment_maps>',
    FRAGMENT_NORMAL,
  );
}

export function applyCloth<M extends Material>(material: M): M {
  return chainShaderPatch(material, 'riderCloth', patch);
}
