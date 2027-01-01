import { FAN_RE, POINTS } from '../constants';
import { BESIDE_THE_EARTH, STRETCHED, f } from './glsl';

export const DEEP_PLACE = /* glsl */ `
uniform float uNose;
vec3 fannedOut(vec3 place, float plane) {
  if (plane == 0.) return place;
  float reach = length(place.xy);
  float aside = plane * reach / sqrt(reach * reach + ${f(FAN_RE * FAN_RE)});
  float square = aside * aside;
  float day = smoothstep(4., -4., place.x);
  float wide = 2.3 * uNose * uNose * max(1. + place.x / uNose, .35);
  float flat_ = sqrt(max(1. - square / wide, .12));
  return vec3(place.x + day * square / (2.3 * uNose), place.y * mix(flat_, 1., day * .6), aside);
}
`;

export const SHEET_READ = /* glsl */ `
uniform sampler2D uSheet;
vec4 placeOf(int row, int point) { return texelFetch(uSheet, ivec2(clamp(point, 0, ${POINTS - 1}), row * 2), 0); }
vec4 paintOf(int row, int point) { return texelFetch(uSheet, ivec2(clamp(point, 0, ${POINTS - 1}), row * 2 + 1), 0); }
`;

export const LINE_VERTEX = /* glsl */ `
attribute vec4 aLine;
uniform float uStride;
uniform float uWide;
varying vec3 vPlace;
varying vec4 vPaint;
varying float vSide;
varying float vBeat;
varying float vCore;
${STRETCHED}
${SHEET_READ}
${DEEP_PLACE}
void main() {
  int row = int(aLine.x);
  int point = int(position.x * uStride + .5);
  int hop = int(uStride + .5);
  vec4 paint = paintOf(row, point);
  float strong = max(paint.r, max(paint.g, paint.b));
  paint.rgb *= (aLine.w > 0. ? min(1., .2 / max(strong, 1e-4)) : 1.) * aLine.z;
  if (paint.a <= 0. || strong <= .001) { gl_Position = vec4(2., 2., 2., 1.); return; }
  mat4 toClip = projectionMatrix * modelViewMatrix;
  vec4 at = placeOf(row, point);
  vec3 place = fannedOut(at.xyz, aLine.y);
  vec4 here = toClip * vec4(place, 1.);
  vec4 before = toClip * vec4(fannedOut(placeOf(row, point - hop).xyz, aLine.y), 1.);
  vec4 after = toClip * vec4(fannedOut(placeOf(row, point + hop).xyz, aLine.y), 1.);
  float least = max(.62, uView.y / 1300.);
  float wide = uWide * paint.a * pixelsAt(here.w);
  float core = max(wide, least);
  float reach = core * 3.2 + 1.5;
  vPlace = place;
  float edge = abs(here.y / here.w);
  vPaint = vec4(paint.rgb, min(wide / least, 1.) * (paint.a < 1. ? 1. - .75 * smoothstep(.35, 1., edge) : 1.));
  vSide = position.y * reach;
  vBeat = at.w;
  vCore = core;
  gl_Position = widened(here, before, after, position.y, reach);
}
`;

export const LINE_FRAGMENT = /* glsl */ `
uniform float uFront;
uniform float uKnotRe;
uniform float uFlash;
uniform float uLines;
varying vec3 vPlace;
varying vec4 vPaint;
varying float vSide;
varying float vBeat;
varying float vCore;
${BESIDE_THE_EARTH}
void main() {
  float away = abs(vSide) / vCore;
  float core = exp(-away * away * 1.1);
  float halo = exp(-away * 1.6) * .22 * smoothstep(3.2, 1.6, away);
  float reach = length(vPlace);
  float behind = reach - uFront;
  float wave = behind < 0. ? exp(-behind * behind * 1.6) : exp(-behind * .42);
  float earthward = smoothstep(uKnotRe, uKnotRe - 3., reach) * smoothstep(0., 2., vPlace.x);
  float pulse = vBeat * uFlash * wave * earthward;
  float strong = max(vPaint.r, max(vPaint.g, vPaint.b));
  vec3 light = vPaint.rgb * (1. + pulse * 2.6) + vec3(1., .88, .66) * pulse * strong * 1.2;
  gl_FragColor = vec4(light * vPaint.a * uLines * (core + halo) * clearOfTheEarth(vPlace), 1.);
}
`;

export const ARROW_VERTEX = /* glsl */ `
attribute vec4 aArrow;
uniform float uSize;
uniform float uSouth;
varying vec2 vAt;
varying vec4 vPaint;
varying vec3 vPlace;
${STRETCHED}
${SHEET_READ}
void main() {
  int row = int(aArrow.x);
  int point = int(aArrow.y);
  vec4 paint = paintOf(row, point);
  if (aArrow.y < 0. || paint.a <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  mat4 toClip = projectionMatrix * modelViewMatrix;
  vec3 place = mix(placeOf(row, point).xyz, placeOf(row, point + 1).xyz, fract(aArrow.y));
  vec4 here = toClip * vec4(place, 1.);
  vec4 before = toClip * vec4(placeOf(row, point - 1).xyz, 1.);
  vec4 after = toClip * vec4(placeOf(row, point + 2).xyz, 1.);
  vec2 run = (after.xy / after.w - before.xy / before.w) * uView * aArrow.z * (aArrow.w > .5 ? 1. : uSouth);
  vec2 way = normalize(run + vec2(1e-6, 0.));
  float size = max(uSize * pixelsAt(here.w), uView.y / 88.) * (aArrow.w > .5 ? 1. : 1.35);
  vec2 corner = way * position.x + vec2(-way.y, way.x) * position.y;
  here.xy += corner * size / uView * 2. * here.w;
  vAt = position.xy;
  float strong = max(paint.r, max(paint.g, paint.b));
  vPaint = vec4(paint.rgb, clamp(strong * 3.2, 0., 1.2));
  vPlace = place;
  gl_Position = here;
}
`;

export const ARROW_FRAGMENT = /* glsl */ `
uniform float uLines;
varying vec2 vAt;
varying vec4 vPaint;
varying vec3 vPlace;
${BESIDE_THE_EARTH}
void main() {
  vec2 from = vec2(vAt.x - .7, abs(vAt.y));
  vec2 wing = normalize(vec2(-1.35, .62));
  float down = clamp(dot(from, wing), 0., 1.35);
  float away = length(from - wing * down) / max(fwidth(vAt.x), 1e-4);
  float thick = mix(1.05, .55, down / 1.35);
  float stroke = smoothstep(thick + .8, thick - .3, away);
  vec3 light = vPaint.rgb / max(max(vPaint.r, max(vPaint.g, vPaint.b)), 1e-3);
  gl_FragColor = vec4(light * uLines * vPaint.a * stroke * clearOfTheEarth(vPlace), 1.);
}
`;
