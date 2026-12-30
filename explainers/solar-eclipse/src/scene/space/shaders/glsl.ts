import { Color } from 'three';
import { glslFloat } from '@core/scene/shaderPatch';

const DIGITS = 5;

export const f = (value: number): string => glslFloat(value, DIGITS);

export const vec3 = (place: readonly number[]): string => `vec3(${place.map(f).join(', ')})`;

export function toneOf(color: string): string {
  const { r, g, b } = new Color(color);
  return vec3([r, g, b]);
}

export const DITHER = /* glsl */ `
float grainAt(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
`;

export const DEVELOP = /* glsl */ `
vec3 developed(vec3 light) {
  vec3 seen = 1. - exp(-light * 1.5);
  return seen;
}
`;

export const FINISH = /* glsl */ `
  #include <colorspace_fragment>
  gl_FragColor.rgb += (grainAt(gl_FragCoord.xy) - .5) / 255.;
`;

export const MAPPED = /* glsl */ `
vec2 mapAt(vec3 g) {
  return vec2(atan(-g.z, g.x) * .15915494 + .5, .5 - asin(clamp(g.y, -1., 1.)) * .31830989);
}
vec2 wrapped(vec2 step_) { return vec2(step_.x - floor(step_.x + .5), step_.y); }
vec2 tiled(vec2 at, vec2 times) {
  return vec2(at.x * times.x, .5 + .22 * (4. * abs(fract(at.y * times.y * 1.136) - .5) - 1.));
}
`;
