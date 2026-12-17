import { Color, Vector2, Vector3 } from 'three';
import type { IUniform } from 'three';
import type { Scheme } from '@core/theme';
import { SUN_POSITIONS, sunDirection } from '../../../theme';
import { WORLD_LOOKS } from './looks';
import type { WorldLook } from './looks';

const FAR_FADE = { start: 6000, end: 16000 } as const;

export type Uniforms = Record<string, IUniform>;

const COLOR_KEYS = [
  'zenith',
  'horizon',
  'horizonSun',
  'glow',
  'belt',
  'cloud',
  'cloudLit',
  'skyLight',
  'groundLight',
  'sand',
  'urban',
  'green',
  'asphalt',
  'sea',
  'shallow',
] as const satisfies readonly (keyof WorldLook)[];

const uniformName = (key: string): string => `u${key[0].toUpperCase()}${key.slice(1)}`;

export function atmosphereUniforms(): Uniforms {
  const uniforms: Uniforms = {
    uSun: { value: new Vector3() },
    uSunLight: { value: new Color() },
    uHaze: { value: new Vector2() },
    uNight: { value: 0 },
    uCover: { value: 0 },
    uShadow: { value: 0 },
    uTime: { value: 0 },
    uBlur: { value: 0 },
  };
  COLOR_KEYS.forEach((key) => (uniforms[uniformName(key)] = { value: new Color() }));
  return uniforms;
}

export function applyLook(uniforms: Uniforms, scheme: Scheme): void {
  const look = WORLD_LOOKS[scheme];
  (uniforms.uSun.value as Vector3).set(...sunDirection(SUN_POSITIONS[scheme])).normalize();
  (uniforms.uSunLight.value as Color).set(look.sunLight).multiplyScalar(look.sunPower);
  (uniforms.uHaze.value as Vector2).set(look.haze, look.hazeHeight);
  uniforms.uNight.value = look.night;
  uniforms.uCover.value = look.cover;
  uniforms.uShadow.value = look.shadow;
  COLOR_KEYS.forEach((key) => (uniforms[uniformName(key)].value as Color).set(look[key]));
}

export const ATMOSPHERE = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uSunLight;
uniform vec3 uSkyLight;
uniform vec3 uGroundLight;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uHorizonSun;
uniform vec3 uGlow;
uniform vec3 uBelt;
uniform vec2 uHaze;
uniform float uNight;
uniform float uTime;
uniform float uBlur;

float hash12(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}

float sunward(vec3 d) {
  return dot(normalize(d.xz + vec2(1e-5)), normalize(uSun.xz)) * 0.5 + 0.5;
}

vec3 skyBase(vec3 d) {
  float y = max(d.y, 0.0);
  float s = sunward(d);
  vec3 c = mix(uHorizon, uHorizonSun, pow(s, 4.0));
  c = mix(c, uZenith, smoothstep(0.0, 1.0, pow(y, 0.45) * (1.45 - 0.5 * s)));
  float belt = (1.0 - s) * smoothstep(0.0, 0.04, y) * (1.0 - smoothstep(0.06, 0.22, y));
  return mix(c, uBelt, belt * 0.45);
}

vec3 sunGlow(vec3 d) {
  float sd = max(dot(d, uSun), 0.0);
  return uGlow * (0.28 * pow(sd, 6.0) + 0.8 * pow(sd, 48.0)) * (1.0 - 0.6 * max(d.y, 0.0));
}

vec3 skyColor(vec3 d) {
  return skyBase(d) + sunGlow(d);
}

vec3 hazed(vec3 color, vec3 p) {
  vec3 ray = p - cameraPosition;
  float dist = length(ray);
  float k = 1.0 / uHaze.y;
  float y0 = max(cameraPosition.y, 0.0);
  float y1 = max(p.y, 0.0);
  float dy = (y1 - y0) * k;
  float avg = abs(dy) < 1e-3 ? exp(-y0 * k) : (exp(-y0 * k) - exp(-y1 * k)) / dy;
  float f = 1.0 - exp(-uHaze.x * dist * avg);
  f = max(f, smoothstep(${FAR_FADE.start.toFixed(1)}, ${FAR_FADE.end.toFixed(1)}, dist));
  vec3 level = normalize(vec3(ray.x, max(ray.y, 0.0) * 0.25, ray.z) + vec3(1e-4));
  return mix(color, skyBase(level) + sunGlow(level) * 0.2, f);
}

vec3 envColor(vec3 r) {
  vec3 level = normalize(vec3(r.x, max(r.y, 0.0), r.z) + vec3(1e-4));
  vec3 sky = skyBase(level) + sunGlow(level) * smoothstep(-0.1, 0.0, r.y);
  return mix(sky, uGroundLight * 0.5, smoothstep(0.0, 0.25, -r.y));
}

float sunReach(float y) {
  return mix(1.0, 0.18 + 0.82 * smoothstep(6.0, 170.0, y), uNight);
}

vec3 lit(vec3 albedo, vec3 n, float reach) {
  float d = max(dot(n, uSun), 0.0) * reach;
  vec3 ambient = mix(uGroundLight, uSkyLight, n.y * 0.5 + 0.5);
  return albedo * (d * uSunLight + ambient);
}
`;

export const FINISH = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;
