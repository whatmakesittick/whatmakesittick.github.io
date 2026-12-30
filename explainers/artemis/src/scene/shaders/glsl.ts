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
