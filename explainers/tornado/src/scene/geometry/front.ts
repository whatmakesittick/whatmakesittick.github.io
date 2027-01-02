import { vec } from '../shaders/text';

const COOL_NORTH = [-0.3, -0.954] as const;
const COOL_WEST = [-0.92, -0.39] as const;
const ROUNDED_M = 1400;
const SHIFTED_M = -120;

export function coolSideM(x: number, z: number): number {
  const north = x * COOL_NORTH[0] + z * COOL_NORTH[1];
  const west = x * COOL_WEST[0] + z * COOL_WEST[1];
  const close = Math.max(ROUNDED_M - Math.abs(north - west), 0) / ROUNDED_M;
  return Math.max(north, west) + close * close * ROUNDED_M * 0.25 - SHIFTED_M;
}

export const FRONT_GLSL = /* glsl */ `
float coolSideAt(vec2 p) {
  float north = dot(p, ${vec(...COOL_NORTH)});
  float west = dot(p, ${vec(...COOL_WEST)});
  float close = max(${ROUNDED_M}. - abs(north - west), 0.) / ${ROUNDED_M}.;
  return max(north, west) + close * close * ${ROUNDED_M}. * .25 - (${SHIFTED_M}.);
}
`;
