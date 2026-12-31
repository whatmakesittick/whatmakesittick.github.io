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
varying float vShare;
varying float vCore;
${STRETCHED}
${SHEET_READ}
${DEEP_PLACE}
void main() {
  int row = int(aLine.x);
  int point = int(position.x * uStride + .5);
  int hop = int(uStride + .5);
  vec4 paint = paintOf(row, point);
  paint.a = (aLine.w > 0. ? min(paint.a, .24) : paint.a) * aLine.z;
  if (paint.a <= .001) { gl_Position = vec4(2., 2., 2., 1.); return; }
  mat4 toClip = projectionMatrix * modelViewMatrix;
  vec4 at = placeOf(row, point);
  vec3 place = fannedOut(at.xyz, aLine.y);
  vec4 here = toClip * vec4(place, 1.);
  vec4 before = toClip * vec4(fannedOut(placeOf(row, point - hop).xyz, aLine.y), 1.);
  vec4 after = toClip * vec4(fannedOut(placeOf(row, point + hop).xyz, aLine.y), 1.);
  float least = max(.62, uView.y / 1300.);
  float wide = uWide * pixelsAt(here.w);
  float core = max(wide, least);
  float reach = core * 3.2 + 1.5;
  vPlace = place;
  vPaint = vec4(paint.rgb, paint.a * min(wide / least, 1.));
  vSide = position.y * reach;
  vShare = at.w;
  vCore = core;
  gl_Position = widened(here, before, after, position.y, reach);
}
`;

export const LINE_FRAGMENT = /* glsl */ `
uniform float uPulse;
uniform float uFlash;
uniform float uLines;
varying vec3 vPlace;
varying vec4 vPaint;
varying float vSide;
varying float vShare;
varying float vCore;
${BESIDE_THE_EARTH}
void main() {
  float away = abs(vSide) / vCore;
  float core = exp(-away * away * 1.1);
  float halo = exp(-away * 1.6) * .22 * smoothstep(3.2, 1.6, away);
  float pulse = 0.;
  if (vShare >= 0. && uFlash > 0.) {
    vec3 trail = vec3(uPulse, uPulse - .16, uPulse - .32) - fract(vShare);
    vec3 beat = exp(-trail * trail * vec3(900., 500., 300.)) * floor(vShare) * .01;
    pulse = dot(beat, vec3(1., .5, .25)) * uFlash;
  }
  vec3 light = vPaint.rgb * (1. + pulse * 4.) + vec3(1., .88, .66) * pulse * 2.;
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
  if (paint.a <= .001) { gl_Position = vec4(2., 2., 2., 1.); return; }
  mat4 toClip = projectionMatrix * modelViewMatrix;
  vec3 place = mix(placeOf(row, point).xyz, placeOf(row, point + 1).xyz, fract(aArrow.y));
  vec4 here = toClip * vec4(place, 1.);
  vec4 before = toClip * vec4(placeOf(row, point - 1).xyz, 1.);
  vec4 after = toClip * vec4(placeOf(row, point + 2).xyz, 1.);
  vec2 run = (after.xy / after.w - before.xy / before.w) * uView * aArrow.z * (aArrow.w > .5 ? 1. : uSouth);
  vec2 way = normalize(run + vec2(1e-6, 0.));
  float size = max(uSize * pixelsAt(here.w), uView.y / 88.) * (aArrow.w > .5 ? 1. : 1.35);
  vec2 corner = way * position.x + vec2(-way.y, way.x) * position.y * .72;
  here.xy += corner * size / uView * 2. * here.w;
  vAt = position.xy;
  vPaint = paint;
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
  float across = abs(vAt.y);
  float tip = .75 - across * 1.5 - vAt.x;
  float tail = vAt.x + .62 - across * .55;
  float edge = fwidth(vAt.x) * 1.2;
  float cover = smoothstep(0., edge, tip) * smoothstep(0., edge, tail);
  gl_FragColor = vec4(vPaint.rgb * vPaint.a * uLines * 2.4 * cover * clearOfTheEarth(vPlace), 1.);
}
`;
