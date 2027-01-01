import { Color } from 'three';
import { glslFloat } from '@core/scene/shaderPatch';

const DIGITS = 5;

export const f = (value: number): string => glslFloat(value, DIGITS);

export function tone(color: string, gain = 1): string {
  const { r, g, b } = new Color(color);
  return `vec3(${[r, g, b].map((channel) => f(channel * gain)).join(', ')})`;
}

export const GRAIN = /* glsl */ `
float grainAt(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
`;

export const BESIDE_THE_EARTH = /* glsl */ `
float clearOfTheEarth(vec3 place) {
  vec3 ray = place - cameraPosition;
  float far = length(ray);
  ray /= far;
  float middle = -dot(cameraPosition, ray);
  float beside = length(cameraPosition + ray * middle);
  float behind = step(middle, far - .02);
  return 1. - behind * (1. - smoothstep(.985, 1.01, beside));
}
`;

export const STRETCHED = /* glsl */ `
uniform vec2 uView;
vec4 widened(vec4 here, vec4 before, vec4 after, float side, float reach) {
  vec2 run = (after.xy / after.w - before.xy / before.w) * uView;
  vec2 way = normalize(run + vec2(1e-6, 0.));
  here.xy += vec2(-way.y, way.x) * side * reach / uView * 2. * here.w;
  return here;
}
float pixelsAt(float w) { return projectionMatrix[1][1] * uView.y * .5 / w; }
`;

export const PLASMA_TONE = /* glsl */ `
vec3 plasmaTone(float heat) {
  float gold = min(heat, 1.);
  float green = mix(.05, .6, gold * gold * (3. - 2. * gold)) + .2 * smoothstep(1., 3.5, heat);
  float blue = .2 * exp(-heat * 6.) + .03 + .1 * gold + .55 * smoothstep(.9, 3.5, heat);
  return heat * vec3(1., green, blue);
}
`;

export const COVER_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy * .5 + .5;
  gl_Position = vec4(position.xy, 0., 1.);
}
`;
