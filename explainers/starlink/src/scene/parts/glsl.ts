import { Color } from 'three';
import { glslFloat } from '@core/scene/shaderPatch';
import { SUN } from '../../model/layout';
import { EARTH_RADIUS, EARTH_RADIUS_KM } from '../../model/scale';
import type { Point } from '../../ids';

const DIGITS = 6;

export const f = (value: number): string => glslFloat(value, DIGITS);

export const vec3 = (point: Point): string => `vec3(${point.map(f).join(', ')})`;

export function toneOf(color: string): string {
  const { r, g, b } = new Color(color);
  return vec3([r, g, b]);
}

export const SEEN_GLSL = /* glsl */ `
float seen(float light) { return pow(max(light, 0.), 2.2); }
`;

export const GRAIN_GLSL = /* glsl */ `
float grainAt(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec3 undithered(vec3 colour) { return colour + (grainAt(gl_FragCoord.xy) - .5) / 255.; }
`;

export const EARTH_GLSL = /* glsl */ `
const vec3 SUN = ${vec3(SUN)};
uniform vec3 uMiddle;
const float RADIUS = ${f(EARTH_RADIUS)};
const float RADIUS_KM = ${f(EARTH_RADIUS_KM)};
const float AIR_KM = 8.;
const float THIN = .024;
const vec3 LIMB = vec3(1.7, 3.6, 7.2);
const vec3 EXTINCTION = vec3(.030, .080, .172);

vec3 sunAt(float mu, float km) {
  float low = (RADIUS_KM + km) * sqrt(max(0., 1. - mu * mu)) - RADIUS_KM;
  float column = mu > 0.
    ? exp(-km / AIR_KM) / (mu + THIN)
    : min(400., exp(-low / AIR_KM) * 2. / THIN - exp(-km / AIR_KM) / (THIN - mu));
  return exp(-EXTINCTION * column);
}
vec3 airGlow(float amount, vec3 n, vec3 d, float km, float grazing) {
  float mu = dot(n, SUN);
  float ahead = max(dot(d, SUN), 0.);
  float phase = .7 + .3 * ahead * ahead + .8 * pow(ahead, 16.);
  vec3 dusk = vec3(.04, .12, .33) * smoothstep(-.3, .04, mu) * mix(.35, 1., grazing);
  vec3 night = vec3(.010, .032, .085);
  vec3 sunny = sunAt(mu, km) * mix(smoothstep(-.03, .5, mu), 1., grazing);
  return (1. - exp(-LIMB * amount)) * (phase * (sunny * 1.25 + dusk) + night);
}
`;

export const DISPLAY_GLSL = /* glsl */ `
vec3 developed(vec3 light) { return 1. - exp(-light * 1.45); }
`;
