import { MOON_RADIUS } from '../../../model';
import { BEHIND_THE_MOON } from './behindTheMoon';
import { DITHER, FINISH, f } from './glsl';

const REACH = 2.4;
const CLEAR_END = 1.8;
const SHEET = 0.35;
const SHEET_AREA = SHEET * Math.sqrt(Math.PI);

export const CONE_VERTEX = /* glsl */ `
uniform vec3 uMoon;
uniform vec4 uDust;
varying vec3 vPlace;
void main() {
  vPlace = vec3(uMoon.xy + position.xy * uDust.z * ${f(REACH)} * 1.03, mix(uDust.x, uDust.y, position.z));
  gl_Position = projectionMatrix * viewMatrix * vec4(vPlace, 1.);
}
`;

export const CONE_FRAGMENT = /* glsl */ `
uniform vec4 uDust;
uniform float uFade;
uniform float uWarm;
varying vec3 vPlace;
${BEHIND_THE_MOON}
${DITHER}
const float MOON = ${f(MOON_RADIUS)};
const float SHEET = ${f(SHEET)};
const vec3 WARM = vec3(1., .79, .57);
const vec3 COOL = vec3(.55, .63, .86);

float ballAt(vec3 from, vec3 d, float radius) {
  float b = dot(from, d);
  float inside = b * b - dot(from, from) + radius * radius;
  return inside < 0. ? 1e6 : -b - sqrt(inside);
}
void main() {
  vec3 d = normalize(vPlace - cameraPosition);
  vec3 eye = cameraPosition - vec3(uMoon.xy, 0.);
  float slant = max(length(d.xy), 1e-3);
  float nearest = -dot(eye.xy, d.xy) / (slant * slant);
  float beside = length(eye.xy + d.xy * nearest);
  float along = abs(d.z) < 1e-4 ? 1e-4 : d.z;
  vec2 ends = (uDust.xy - eye.z) / along;
  vec2 heart = (vec2(uDust.x + ${f(CLEAR_END)}, uDust.y - uFade) - eye.z) / along;
  float middle = clamp(nearest, max(min(heart.x, heart.y), 0.), max(heart.x, heart.y));
  float half_ = SHEET * 1.8 / slant;
  float from = max(max(min(ends.x, ends.y), 0.), middle - half_);
  float to = min(max(ends.x, ends.y), middle + half_);
  float earth = ballAt(cameraPosition, d, .9985);
  float over = earth > 0. && earth < 1e5 ? 1. : 0.;
  if (over > 0.) to = min(to, earth);
  float moon = ballAt(cameraPosition - uMoon, d, MOON);
  if (moon > 0.) to = min(to, moon);
  if (to <= from) discard;
  float step_ = (to - from) / float(STEPS);
  float t = from + step_ * grainAt(gl_FragCoord.xy);
  float light = 0.;
  float deep = 0.;
  for (int i = 0; i < STEPS; i++) {
    vec3 p = cameraPosition + d * t;
    float aside = (t - middle) * slant / SHEET;
    vec2 seen = behindTheMoon(p);
    vec2 out_ = p.xy / uDust.z;
    float here = exp(-aside * aside - dot(out_, out_))
      * smoothstep(uDust.x, uDust.x + uFade, p.z) * smoothstep(uDust.y, uDust.y - uFade, p.z);
    light += here * seen.x;
    deep += here * seen.y;
    t += step_;
  }
  float share = step_ * slant / ${f(SHEET_AREA)} * mix(.3, 1., smoothstep(2.5, 6., length(cameraPosition)));
  light *= share;
  vec2 place = (eye.xy + d.xy * middle) * 1.7;
  light *= 1. + .06 * (sin(place.x + 1.7 * sin(place.y * .8 + 1.)) + sin(place.y * 1.4 + 1.3 * sin(place.x * .9)));
  gl_FragColor = vec4(mix(COOL, WARM, uWarm * smoothstep(0., .55, light)) * light * uDust.w * mix(1., .25, over), 1.);
  ${FINISH}
  gl_FragColor.a = deep * share * .2 * over;
}
`;
