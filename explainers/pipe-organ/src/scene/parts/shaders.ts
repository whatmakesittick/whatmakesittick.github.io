import { AdditiveBlending, Color, DoubleSide, NormalBlending, ShaderMaterial } from 'three';
import type { Blending, IUniform } from 'three';
import { activeScheme } from '@core/theme';
import { THEME } from '../../theme';

export const GLOW_BLENDING: Blending =
  activeScheme() === 'dark' ? AdditiveBlending : NormalBlending;

const VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const HEAD = `
uniform float uTime;
uniform float uLevel;
uniform float uStopped;
uniform vec3 uWarm;
uniform vec3 uCool;
varying vec2 vUv;
const float PI = 3.14159265;
`;

const TAIL = `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;

export interface WaveUniforms {
  [key: string]: IUniform;
  uTime: IUniform<number>;
  uLevel: IUniform<number>;
  uStopped: IUniform<number>;
}

export type WaveMaterial = ShaderMaterial & { uniforms: WaveUniforms };

function material(fragment: string, blending: Blending, vertex = VERTEX): WaveMaterial {
  return new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uLevel: { value: 0 },
      uStopped: { value: 0 },
      uNoise: { value: 0 },
      uWarm: { value: new Color(THEME.wave) },
      uCool: { value: new Color(THEME.wind) },
      uJet: { value: new Color(THEME.jet) },
    },
    vertexShader: vertex,
    fragmentShader: `${HEAD}${fragment}`,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending,
  }) as unknown as WaveMaterial;
}

const STANDING = `
void main() {
  float s = vUv.y;
  float x = vUv.x - 0.5;
  float motion = mix(abs(cos(s * PI)), cos(s * PI * 0.5), uStopped);
  float pressure = mix(sin(s * PI), sin(s * PI * 0.5), uStopped);
  float swing = cos(uTime * 7.0);
  float envelope = motion * 0.44;
  float px = max(fwidth(vUv.x), 0.0005);
  float outline = 1.0 - smoothstep(px, px * 2.4, abs(abs(x) - envelope));
  float live = 1.0 - smoothstep(px * 1.2, px * 3.0, abs(x - envelope * swing));
  float mirror = 1.0 - smoothstep(px * 1.2, px * 3.0, abs(x + envelope * swing));
  vec3 tone = mix(uCool, uWarm, smoothstep(-0.7, 0.7, swing));
  float fill = pressure * (0.35 + 0.6 * abs(swing)) * uLevel;
  float lines = max(outline * 0.8, max(live, mirror)) * uLevel;
  vec3 color = mix(vec3(0.015), tone, clamp(fill, 0.0, 1.0));
  color = mix(color, mix(uWarm, vec3(1.0), max(live, mirror) * 0.7), lines);
  gl_FragColor = vec4(color, max(mix(0.45, 0.82, uLevel), lines));
  ${TAIL}
}`;

const SHIMMER = `
void main() {
  float s = vUv.y;
  float pressure = mix(sin(s * PI), sin(s * PI * 0.5), uStopped);
  float pulse = 0.65 + 0.35 * sin(uTime * 9.0);
  float ripple = 0.75 + 0.25 * sin(s * 26.0 - uTime * 11.0);
  gl_FragColor = vec4(uWarm, uLevel * pressure * pulse * ripple * 0.34);
  ${TAIL}
}`;

const RINGS = `
void main() {
  vec2 from = vUv - 0.5;
  float r = length(from) * 2.0;
  float wave = fract(r * 3.0 - uTime * 1.4);
  float ring = smoothstep(0.62, 0.9, wave) * (1.0 - smoothstep(0.9, 1.0, wave));
  float fade = (1.0 - smoothstep(0.35, 1.0, r)) * smoothstep(0.1, 0.3, r);
  gl_FragColor = vec4(uWarm, uLevel * ring * fade * 0.55);
  ${TAIL}
}`;

const BODY_PRESSURE = `
void main() {
  float s = vUv.y;
  float swing = cos(uTime * 10.0);
  float shape = sin(min(s * 0.75 + 0.1, 1.0) * PI * 0.5);
  float travel = smoothstep(0.1, 0.95, 0.5 + 0.5 * sin(s * 20.0 - uTime * 6.0));
  vec3 tone = mix(uCool, uWarm, smoothstep(-0.6, 0.6, swing * cos(s * 5.0)));
  float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(0.0, 0.12, 1.0 - vUv.x);
  float fade = 1.0 - smoothstep(0.7, 1.0, s);
  float alpha = uLevel * edge * fade * shape * (0.22 + 0.3 * abs(swing) + 0.38 * travel);
  gl_FragColor = vec4(tone, alpha);
  ${TAIL}
}`;

const JET_VERTEX = `
uniform float uTime;
uniform float uLevel;
uniform float uNoise;
uniform float uRise;
uniform float uReach;
uniform float uSpread;
varying vec2 vUv;
void main() {
  vUv = uv;
  float s = uv.y * uReach;
  float swing = sin(uTime * 10.0 - s * 2.4) * uLevel;
  float ragged = (sin(s * 17.0 - uTime * 23.0) * 0.55 + sin(s * 31.0 - uTime * 37.0) * 0.45)
    * uNoise;
  float centre = (swing * 0.044 + ragged * 0.022) * s * s;
  float width = mix(0.019, uSpread, uv.y) * (1.0 + uNoise * 0.8 * uv.y);
  vec3 at = vec3(centre + (uv.x - 0.5) * width, s * uRise, 0.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
}`;

const JET = `
uniform vec3 uJet;
uniform float uAlpha;
void main() {
  float across = 1.0 - smoothstep(0.2, 0.5, abs(vUv.x - 0.5));
  float flow = 0.72 + 0.28 * sin(vUv.y * 34.0 - uTime * 18.0);
  float fade = 1.0 - smoothstep(0.7, 1.0, vUv.y);
  float core = 1.0 - smoothstep(0.04, 0.22, abs(vUv.x - 0.5));
  vec3 color = mix(uCool, uJet, core);
  gl_FragColor = vec4(color, uAlpha * across * flow * fade);
  ${TAIL}
}`;

export const standingWave = (): WaveMaterial => material(STANDING, NormalBlending);
export const shimmer = (): WaveMaterial => material(SHIMMER, GLOW_BLENDING);
export const soundRings = (): WaveMaterial => material(RINGS, GLOW_BLENDING);
export const outwardRings = (): WaveMaterial =>
  material(
    RINGS.replace('uLevel * ring', 'smoothstep(0.5, 0.56, vUv.x) * uLevel * ring'),
    GLOW_BLENDING,
  );
export const bodyPressure = (): WaveMaterial => material(BODY_PRESSURE, NormalBlending);

export interface JetShape {
  riseM: number;
  reach: number;
  spreadM: number;
}

export function jetSheet({ riseM, reach, spreadM }: JetShape): WaveMaterial {
  const jet = material(JET, NormalBlending, JET_VERTEX);
  Object.assign(jet.uniforms, {
    uRise: { value: riseM },
    uReach: { value: reach },
    uSpread: { value: spreadM },
  });
  jet.uniforms.uAlpha = { value: 0 };
  return jet;
}
