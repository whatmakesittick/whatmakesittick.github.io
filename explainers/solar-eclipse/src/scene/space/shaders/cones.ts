import { MOON_RADIUS } from '../../../model';
import { SPACE } from '../../../theme';
import { DITHER, FINISH, f, toneOf } from './glsl';

export const CONE_VERTEX = /* glsl */ `
uniform vec3 uMoon;
uniform float uEnd;
uniform vec2 uSpread;
varying vec3 vPlace;
void main() {
  float z = mix(uEnd, uMoon.z, position.z);
  float reach = max(${f(MOON_RADIUS)}, ${f(MOON_RADIUS)} + uSpread.x * (uMoon.z - uEnd)) * 1.03;
  vPlace = vec3(uMoon.xy + position.xy * reach, z);
  gl_Position = projectionMatrix * viewMatrix * vec4(vPlace, 1.);
}
`;

export const CONE_FRAGMENT = /* glsl */ `
uniform vec3 uMoon;
uniform float uEnd;
uniform float uLands;
uniform vec2 uSpread;
varying vec3 vPlace;
${DITHER}
const float MOON = ${f(MOON_RADIUS)};
const vec3 PALE = ${toneOf(SPACE.penumbra)};
const vec3 DARK = ${toneOf(SPACE.umbra)};

float ballAt(vec3 from, vec3 d, float radius) {
  float b = dot(from, d);
  float inside = b * b - dot(from, from) + radius * radius;
  return inside < 0. ? 1e6 : -b - sqrt(inside);
}
void main() {
  vec3 d = normalize(vPlace - cameraPosition);
  vec3 eye = cameraPosition - vec3(uMoon.xy, 0.);
  float reach = max(MOON, MOON + uSpread.x * (uMoon.z - uEnd));
  vec2 ends = (vec2(uEnd, uMoon.z) - eye.z) / (abs(d.z) < 1e-4 ? 1e-4 : d.z);
  float from = max(min(ends.x, ends.y), 0.);
  float to = max(ends.x, ends.y);
  float a = max(dot(d.xy, d.xy), 1e-7);
  float b = dot(eye.xy, d.xy);
  float inside = b * b - a * (dot(eye.xy, eye.xy) - reach * reach);
  if (inside <= 0.) discard;
  from = max(from, (-b - sqrt(inside)) / a);
  to = min(to, (-b + sqrt(inside)) / a);
  float earth = ballAt(cameraPosition, d, .9985);
  float over = earth > 0. && earth < 1e5 ? 1. : 0.;
  if (over > 0.) to = min(to, earth);
  float moon = ballAt(cameraPosition - uMoon, d, MOON);
  if (moon > 0. && moon < to) to = moon;
  if (to <= from) discard;
  float step_ = (to - from) / float(STEPS);
  float t = from + step_ * (.3 + .4 * grainAt(gl_FragCoord.xy));
  vec3 total = vec3(0.);
  for (int i = 0; i < STEPS; i++) {
    vec3 p = eye + d * t;
    float down = uMoon.z - p.z;
    float pale = MOON + uSpread.x * down;
    float dark = MOON + uSpread.y * down;
    float r = length(p.xy);
    float share = down / (uMoon.z - uEnd);
    float q = r / pale;
    float body = max(1. - q * q, 0.);
    float core = max(abs(dark), .012);
    float k = r / core;
    float deep = max(1. - k * k, 0.);
    float shell = (k - 1.) * (k < 1. ? 3.2 : 6.);
    float along = mix(smoothstep(1., .45, share), 1. - .8 * smoothstep(.5, 1., share), uLands);
    float tip = mix(along, 1. - smoothstep(.55, .94, share), uLands);
    float beyond = dark < 0. ? .3 : 1.;
    total.x += body * sqrt(body) * (1. - .55 * beyond * smoothstep(1.1, .8, k)) * along / pale;
    total.y += (sqrt(deep) * .75 + exp(-shell * shell) * .5) * beyond * tip / core;
    total.z += sqrt(deep) * beyond * (1. - smoothstep(.8, .985, share)) * uLands / core;
    t += step_;
  }
  total *= step_ * .5;
  vec3 light = PALE * (1. - exp(-total.x * .9)) * .066 + DARK * (1. - exp(-total.y * .5)) * .4;
  float veil = (1. - exp(-total.z * 1.3)) * .15 + (1. - exp(-total.x * .8)) * .05;
  gl_FragColor = vec4(light * mix(1., .9, over), 1.);
  ${FINISH}
  gl_FragColor.a = veil * over;
}
`;
