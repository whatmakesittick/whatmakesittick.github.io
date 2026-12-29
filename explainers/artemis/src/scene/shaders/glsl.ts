import { Color } from 'three';
import { glslFloat } from '@core/scene/shaderPatch';
import type { Point } from '../../ids';

const DIGITS = 6;

export const f = (value: number): string => glslFloat(value, DIGITS);

export const vec3 = (point: Point): string => `vec3(${point.map(f).join(', ')})`;

export function toneOf(color: string): string {
  const { r, g, b } = new Color(color);
  return vec3([r, g, b]);
}

export const OUTPUT_GLSL = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

export const DITHER_GLSL = /* glsl */ `
float ditherAt(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec3 dithered(vec3 colour) { return colour + (ditherAt(gl_FragCoord.xy) - .5) / 255.; }
`;

export const HASH_GLSL = /* glsl */ `
float hash1(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
float hash2(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 u = fract(p);
  u = u * u * (3. - 2. * u);
  return mix(mix(hash2(i), hash2(i + vec2(1., 0.)), u.x), mix(hash2(i + vec2(0., 1.)), hash2(i + 1.), u.x), u.y);
}
float fbm2(vec2 p) {
  float sum = 0.;
  float share = .5;
  for (int octave = 0; octave < 4; octave++) {
    sum += share * noise2(p);
    p = p * 2.03 + 17.1;
    share *= .5;
  }
  return sum;
}
`;
