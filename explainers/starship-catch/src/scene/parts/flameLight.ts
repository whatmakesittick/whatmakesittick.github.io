import { Color, Vector4 } from 'three';
import type { Material } from 'three';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';

const DIGITS = 3;
const REACH_M = { root: 13, tip: 22 } as const;
const FACING = 0.65;
const FLOOR = 0.22;

export const FLAME_GAIN = {
  steel: 1.3,
  paint: 3.2,
  darkPaint: 0.8,
  ground: 1.4,
  hardware: 1.2,
} as const;

export const FLAME_LIGHT = {
  uFlameRoot: { value: new Vector4() },
  uFlameTip: { value: new Vector4() },
  uFlameTone: { value: new Color() },
};

const HEAD = `
uniform vec4 uFlameRoot;
uniform vec4 uFlameTip;
uniform vec3 uFlameTone;
vec3 flameLight(vec3 at, vec3 normal) {
  vec3 span = uFlameTip.xyz - uFlameRoot.xyz;
  float along = clamp(dot(at - uFlameRoot.xyz, span) / max(dot(span, span), 1.0), 0.0, 1.0);
  vec3 toward = uFlameRoot.xyz + span * along - at;
  float reach = dot(toward, toward);
  float facing = clamp(0.5 + 0.5 * dot(normal, toward) * inversesqrt(reach + 0.01), 0.0, 1.0);
  facing = facing * ${glslFloat(FACING, DIGITS)} + ${glslFloat(1 - FACING, DIGITS)};
  float fall = mix(${glslFloat(REACH_M.root ** -2, 5)}, ${glslFloat(REACH_M.tip ** -2, 5)}, along);
  float near = 1.0 / (1.0 + reach * fall);
  return uFlameTone * mix(uFlameRoot.w, uFlameTip.w, along) * facing * near * near;
}`;

function body(gain: number): string {
  return `
  if (uFlameRoot.w + uFlameTip.w > 0.0) {
    vec3 flameAt = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
    vec3 flameNormal = (vec4(normal, 0.0) * viewMatrix).xyz;
    totalEmissiveRadiance += flameLight(flameAt, flameNormal) * max(diffuseColor.rgb, vec3(${glslFloat(FLOOR, DIGITS)})) * ${glslFloat(gain, DIGITS)};
  }`;
}

export function flameLit<M extends Material>(material: M, gain: number): M {
  return chainShaderPatch(material, `flameLight-${gain}`, (shader) => {
    Object.assign(shader.uniforms, FLAME_LIGHT);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${HEAD}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>${body(gain)}`);
  });
}
