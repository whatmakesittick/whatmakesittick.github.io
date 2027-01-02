import { RADAR_AREA } from '../../../model';
import { LAND_GLSL } from '../../geometry/land';
import { f } from '../../shaders/text';
import { THING_LIGHT_GLSL } from '../lightShader';

const NEAR_PAINT = { from: 9000, to: 26_000 } as const;

export const RADAR_GLSL = /* glsl */ `
uniform sampler2D uCodes;
uniform sampler2D uPalette;
uniform float uCell;
uniform float uColumns;
const int STEP_CODES = 8;
const vec2 AREA_FROM = vec2(${f(RADAR_AREA.west)}, ${f(RADAR_AREA.north)});
int codeAt(ivec2 cell) {
  if (any(lessThan(cell, ivec2(0))) || any(greaterThanEqual(cell, ivec2(int(uColumns))))) return 0;
  return int(texelFetch(uCodes, cell, 0).r * 255. + .5);
}
vec3 toneOf(int code) { return texelFetch(uPalette, ivec2(code, 0), 0).rgb; }
float rimAt(ivec2 cell, vec2 inside, vec2 wide) {
  vec2 near = smoothstep(wide * 2., wide, min(inside, 1. - inside));
  ivec2 to = ivec2(inside.x < .5 ? -1 : 1, inside.y < .5 ? -1 : 1);
  float x = codeAt(cell + ivec2(to.x, 0)) == 0 ? near.x : 0.;
  float y = codeAt(cell + ivec2(0, to.y)) == 0 ? near.y : 0.;
  return max(x, y);
}
float stepAt(ivec2 cell, vec2 inside, vec2 wide) {
  vec2 near = smoothstep(wide * 2., wide, min(inside, 1. - inside));
  ivec2 to = ivec2(inside.x < .5 ? -1 : 1, inside.y < .5 ? -1 : 1);
  int own = codeAt(cell);
  float x = abs(codeAt(cell + ivec2(to.x, 0)) - own) > STEP_CODES ? near.x : 0.;
  float y = abs(codeAt(cell + ivec2(0, to.y)) - own) > STEP_CODES ? near.y : 0.;
  return max(x, y);
}
`;

export const SLAB_VERTEX = /* glsl */ `
varying vec3 vP;
void main() {
  vP = (modelMatrix * vec4(position, 1.)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}
`;

export const SLAB_FRAGMENT = /* glsl */ `
${RADAR_GLSL}
uniform vec2 uHeights;
uniform float uSpread;
uniform float uShown;
varying vec3 vP;
const int MOST_CELLS = 72;
const vec3 EDGE = vec3(1.15, 1.2, 1.25);
void main() {
  if (uShown <= 0.) discard;
  vec3 eye = cameraPosition;
  vec3 d = normalize(vP - eye);
  float enter = d.y < 0. ? (uHeights.y - eye.y) / d.y : (uHeights.x - eye.y) / d.y;
  float leave = d.y < 0. ? (uHeights.x - eye.y) / d.y : (uHeights.y - eye.y) / d.y;
  vec2 low = (AREA_FROM - eye.xz) / d.xz;
  vec2 high = (AREA_FROM + uCell * uColumns - eye.xz) / d.xz;
  vec2 first = min(low, high);
  vec2 last = max(low, high);
  float t = max(max(enter, 0.), max(first.x, first.y));
  float end = min(leave, min(last.x, last.y));
  if (t >= end) discard;
  float side = max(first.x, first.y) > max(enter, 0.) ? (first.x > first.y ? 1. : 2.) : 0.;
  vec2 at = (eye.xz + d.xz * (t + .5) - AREA_FROM) / uCell;
  ivec2 cell = ivec2(floor(at));
  vec2 way = sign(d.xz);
  vec2 stride = abs(uCell / d.xz);
  vec2 next = (((vec2(cell) + max(way, 0.)) * uCell + AREA_FROM) - eye.xz) / d.xz;
  vec3 sum = vec3(0.);
  float clear_ = 1.;
  for (int n = 0; n < MOST_CELLS; n++) {
    int code = codeAt(cell);
    float out_ = min(min(next.x, next.y), end);
    if (code > 0) {
      vec3 p = eye + d * t;
      vec2 inside = (p.xz - AREA_FROM) / uCell - vec2(cell);
      float pixel = t * uSpread;
      float up = (p.y - uHeights.x) / (uHeights.y - uHeights.x);
      vec3 tone = toneOf(code);
      float line_ = 0.;
      float shade = 1.;
      if (side < .5) {
        line_ = rimAt(cell, inside, vec2(pixel * 1.1 / uCell));
      } else {
        shade = side < 1.5 ? .58 : .74;
        float along = side < 1.5 ? inside.y : inside.x;
        float top = (1. - up) * (uHeights.y - uHeights.x);
        line_ = smoothstep(pixel * 2.4, pixel * 1.2, top);
        shade *= mix(.72, 1., up);
      }
      float grid = side < .5 ? max(smoothstep(pixel * 1.6, pixel * .6, min(inside.x, 1. - inside.x) * uCell), smoothstep(pixel * 1.6, pixel * .6, min(inside.y, 1. - inside.y) * uCell)) * smoothstep(3., 9., uCell / pixel) : 0.;
      vec3 shown = mix(tone * shade * (1. - .22 * grid), EDGE, line_ * .75);
      float solid = side < .5 ? .86 : .8;
      sum += clear_ * solid * shown;
      clear_ *= 1. - solid;
      if (clear_ < .03) break;
    }
    t = out_;
    if (t >= end) break;
    if (next.x < next.y) {
      cell.x += int(way.x);
      next.x += stride.x;
      side = 1.;
    } else {
      cell.y += int(way.y);
      next.y += stride.y;
      side = 2.;
    }
  }
  if (clear_ > .995) discard;
  gl_FragColor = vec4(sum, 1. - clear_) * uShown;
}
`;

export const LAID_RADAR_VERTEX = /* glsl */ `
${LAND_GLSL}
varying vec3 vP;
varying vec2 vRoad;
void main() {
  vec2 at = position.xz + cameraPosition.xz;
  vRoad = roadAt(at);
  vP = vec3(at.x, gradedLandAt(at, vRoad), at.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}
`;

export const LAID_RADAR_FRAGMENT = /* glsl */ `
${THING_LIGHT_GLSL}
${RADAR_GLSL}
uniform float uSpread;
varying vec3 vP;
void main() {
  vec2 at = (vP.xz - AREA_FROM) / uCell;
  ivec2 cell = ivec2(floor(at));
  int code = codeAt(cell);
  if (code == 0) discard;
  vec2 wide = max(fwidth(at), vec2(1e-5));
  float line_ = rimAt(cell, fract(at), min(wide * 1.1, vec2(.2)));
  float far = smoothstep(${f(NEAR_PAINT.from)}, ${f(NEAR_PAINT.to)}, distance(vP, cameraPosition));
  float step_ = stepAt(cell, fract(at), min(wide * 1.3, vec2(.2)));
  vec3 tone = mix(toneOf(code) * .8, vec3(1.1), line_ * .6);
  float share = mix(.1, .74, far);
  share = max(share, max(step_, line_) * mix(.55, .74, far));
  gl_FragColor = vec4(seen(tone, vP), 1.) * share;
}
`;

export const BEAM_VERTEX = /* glsl */ `
attribute vec2 aAt;
varying vec2 vAt;
void main() {
  vAt = aAt;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
}
`;

export const BEAM_FRAGMENT = /* glsl */ `
uniform float uReachKm;
uniform float uShown;
varying vec2 vAt;
void main() {
  float km = vAt.x * uReachKm / 10.;
  float every = max(fwidth(km), 1e-5);
  float ring = smoothstep(every * 1.6, every * .6, abs(fract(km + .5) - .5)) * smoothstep(.5, .1, every);
  float wall = step(1.5, abs(vAt.y));
  float veil = mix(.13, .26, wall) * smoothstep(0., .03, vAt.x);
  float line_ = ring * .2 * (1. - wall);
  float cover = veil + line_ * (1. - veil);
  gl_FragColor = vec4(mix(vec3(.16, .42, .7) * veil, vec3(.75, 1.05, 1.25), line_), cover) * uShown;
}
`;
