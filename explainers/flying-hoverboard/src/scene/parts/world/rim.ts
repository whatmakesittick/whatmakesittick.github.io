import { Color, Vector2, Vector3 } from 'three';
import type { Material } from 'three';
import { smoothstep } from '@core/math';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import { WATER_Y, surfaceAt } from '../../../model/layout';
import { LOOK, PALETTE } from './look';

export interface RimUniforms {
  uRimPoint: { value: Vector3 };
  uRimLevel: { value: Vector2 };
  uRimColour: { value: Color };
}

const RIM = {
  size: 0.8,
  widest: 0.12,
  falloff: 9,
  pool: 1.6,
  poolFade: [0.3, 2],
  poolLevel: 0.5,
  weaken: [0.5, 2],
  floor: 0.5,
  gone: [4, 8],
  far: 99,
} as const;
const PAD_TOP = 0;
const f = (value: number) => glslFloat(value, 4);

export const RIM_GLSL = /* glsl */ `
uniform vec3 uRimPoint;
uniform vec2 uRimLevel;
uniform vec3 uRimColour;
float glint(vec3 toLight, vec3 normal, vec3 view, float spread) {
  float reach = dot(toLight, toLight);
  vec3 halfway = normalize(toLight * inversesqrt(reach) + view);
  float facing = max(dot(halfway, normal), 0.01);
  float tilt = (1.0 - facing * facing) / (facing * facing);
  return exp(-tilt / (spread + min(${f(RIM.size * RIM.size)} / reach, ${f(RIM.widest)})));
}
vec2 rimLight(vec3 world, vec3 normal, vec3 view, float spread) {
  vec3 toRim = uRimPoint - world;
  float reach = dot(toRim, toRim);
  float pool = exp(-dot(toRim.xz, toRim.xz) / ${f(RIM.pool * RIM.pool)}) * max(dot(normalize(toRim), normal), 0.0);
  return vec2(glint(toRim, normal, view, spread) * uRimLevel.x * ${f(RIM.falloff)} / (${f(RIM.falloff)} + reach), pool * uRimLevel.y);
}
`;

export function createRimUniforms(): RimUniforms {
  return {
    uRimPoint: { value: new Vector3(0, RIM.far, 0) },
    uRimLevel: { value: new Vector2() },
    uRimColour: { value: new Color(PALETTE.rim).multiplyScalar(LOOK.rimGlow) },
  };
}

export function placeRim(uniforms: RimUniforms, [x, z, height]: readonly number[]): void {
  const surface = surfaceAt(x) === 'water' ? WATER_Y : PAD_TOP;
  uniforms.uRimPoint.value.set(x, surface + height, z);
  uniforms.uRimLevel.value.set(
    (1 - (1 - RIM.floor) * smoothstep(height, ...RIM.weaken)) *
      (1 - smoothstep(height, ...RIM.gone)),
    RIM.poolLevel * (1 - smoothstep(height, ...RIM.poolFade)),
  );
}

const PATCH = /* glsl */ `
#include <emissivemap_fragment>
vec2 rimShare = rimLight(vMistWorld, inverseTransformDirection(normal, viewMatrix), normalize(cameraPosition - vMistWorld), RIM_SPREAD);
totalEmissiveRadiance += uRimColour * (rimShare.x * RIM_GAIN + rimShare.y * diffuseColor.rgb);
`;

export function withRimLight<M extends Material>(
  material: M,
  uniforms: RimUniforms,
  spread: number,
  gain: number,
): M {
  return chainShaderPatch(material, 'world-rim', (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = `#define RIM_SPREAD ${f(spread)}\n#define RIM_GAIN ${f(gain)}\n${RIM_GLSL}${shader.fragmentShader.replace('#include <emissivemap_fragment>', PATCH)}`;
  });
}
