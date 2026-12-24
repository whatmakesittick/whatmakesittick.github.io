import type { Intersection, IUniform, Vector3 } from 'three';
import { hitMaterial } from '@core/scene/occlusion';
import { glslFloat } from '@core/scene/shaderPatch';
import { MODULES, MODULE_ROW_Z } from '../../model/layout';

export type CabinId = 'harmony' | 'destiny' | 'columbus' | 'kibo';

export interface Cut {
  readonly axis: 'x' | 'z';
  readonly from: number;
  readonly to: number;
  readonly radius: number;
  readonly middle: number;
  readonly half: number;
}

const DEGREE = Math.PI / 180;
export const ROW_Y = -MODULE_ROW_Z;
export const CROSS_X = MODULES.kibo.from[0];

const arcFromZenith = (from: number, to: number) =>
  ({ middle: ((from + to) / 2) * DEGREE, half: ((to - from) / 2) * DEGREE }) as const;

export const CUTS: Readonly<Record<CabinId, Cut>> = {
  harmony: { axis: 'x', from: 6.56, to: 9.3, radius: 2.24, ...arcFromZenith(-16, 126) },
  destiny: { axis: 'x', from: -2.6, to: 5.2, radius: 2.2, ...arcFromZenith(-16, 104) },
  columbus: { axis: 'z', from: 3, to: 8.3, radius: 2.25, ...arcFromZenith(-16, 104) },
  kibo: { axis: 'z', from: -8, to: -2.9, radius: 2.2, ...arcFromZenith(-16, 104) },
};

export const OPENNESS_UNIFORM = 'openness';

const REACH = { inside: 0.35, outside: 0.6 } as const;
const DIGITS = 4;
const f = (value: number): string => glslFloat(value, DIGITS);

const clause = ({ axis, from, to, radius, middle, half }: Cut): string =>
  `if (p.${axis} > ${f(from)} && p.${axis} < ${f(to)} && inCut(${
    axis === 'x' ? '-p.z' : `${f(CROSS_X)} - p.x`
  }, p.y - ${f(ROW_Y)}, ${f(radius)}, ${f(middle)}, ${f(half)})) discard;`;

export const CUT_HEAD = /* glsl */ `
uniform float uCut;
bool inCut(float side, float up, float radius, float middle, float opening) {
float r = length(vec2(side, up));
return r > radius - ${f(REACH.inside)} && r < radius + ${f(REACH.outside)} && abs(atan(side, up) - middle) < opening * uCut;
}
`;

export const CUT_BODY = /* glsl */ `
if (uCut > 0.0) {
vec3 p = vSpace;
${Object.values(CUTS).map(clause).join('\n')}
}
`;

export function isCutAway({ x, y, z }: Vector3, openness: number): boolean {
  return Object.values(CUTS).some(({ axis, from, to, radius, middle, half }) => {
    const along = axis === 'x' ? x : z;
    const side = axis === 'x' ? -z : CROSS_X - x;
    const up = y - ROW_Y;
    const r = Math.hypot(side, up);
    return (
      along > from &&
      along < to &&
      r > radius - REACH.inside &&
      r < radius + REACH.outside &&
      Math.abs(Math.atan2(side, up) - middle) < half * openness
    );
  });
}

export function blocksLabels(hit: Intersection): boolean {
  const openness = hitMaterial(hit)?.userData[OPENNESS_UNIFORM] as IUniform<number> | undefined;
  return !openness || !isCutAway(hit.point, openness.value);
}
