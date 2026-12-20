import { SOLE } from './constants';

const digits = (value: number) => value.toFixed(4);

export const GLOW_CORNERS: readonly (readonly [number, number])[] = [
  [-1, -0.35],
  [1, -0.35],
  [1, 1],
  [-1, 1],
];

export const PRESSURE_VERTEX = /* glsl */ `
attribute vec2 sole;
attribute vec3 heat;
attribute float kind;
uniform float glow;
varying vec2 vSole;
varying vec3 vHeat;
varying float vKind;
varying float vLow;
void main() {
  vSole = sole;
  vHeat = heat;
  vKind = kind;
  vec3 toCamera = cameraPosition - position;
  vLow = 1.0 - smoothstep(0.1, 0.32, abs(normalize(toCamera).y));
  vec3 world = position;
  if (kind > 0.5) {
    vec3 across = normalize(vec3(toCamera.z, 0.0, -toCamera.x) + 1e-5);
    world += across * sole.x * glow + vec3(0.0, sole.y * glow * 0.9, 0.0);
  }
  gl_Position = projectionMatrix * modelViewMatrix * vec4(world, 1.0);
}`;

export const PRESSURE_FRAGMENT = /* glsl */ `
uniform vec3 cool;
uniform vec3 hot;
uniform float opacity;
varying vec2 vSole;
varying vec3 vHeat;
varying float vKind;
varying float vLow;
const vec2 CENTRE = vec2(0.0, ${digits((SOLE.heelZ + SOLE.toeZ) / 2)});
const vec2 HALF_SIZE = vec2(${digits(SOLE.halfWidth)}, ${digits((SOLE.toeZ - SOLE.heelZ) / 2)});
const float CORNER = ${digits(SOLE.corner)};
const float HALO = ${digits(SOLE.halo / 3)};
const vec2 SPREAD = vec2(0.032, 0.05);
const float BASE = 0.16;
const float BANDS = 4.0;
void main() {
  vec2 offset = (vSole - vHeat.xy) / SPREAD;
  float peak = exp(-dot(offset, offset));
  float level = peak * BANDS;
  float contour = (1.0 - min(abs(fract(level - 0.5) - 0.5) / fwidth(level), 1.0)) * step(0.5, level);
  vec2 q = abs(vSole - CENTRE) - HALF_SIZE + CORNER;
  float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - CORNER;
  float inside = 1.0 - smoothstep(-0.006, 0.0, edge);
  float rim = 1.0 - smoothstep(0.0, 0.004, abs(edge + 0.004));
  float near = exp(-0.3 * dot(offset, offset));
  float glow = clamp(mix(BASE, 1.0, peak) + 0.35 * contour + 0.25 * rim, 0.0, 1.0) * inside;
  float halo = 0.7 * near * exp(-max(edge, 0.0) / HALO) * (1.0 - inside);
  float spot = exp(-2.5 * dot(vSole, vSole));
  float lifted = step(0.5, vKind);
  float alpha = mix(glow + halo, spot * vLow, lifted);
  vec3 tone = mix(cool, hot, mix(max(peak * peak, 0.5 * halo), spot, lifted));
  gl_FragColor = vec4(tone, alpha * vHeat.z * opacity);
  #include <colorspace_fragment>
}`;
