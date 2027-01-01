import { AXIS_GLSL } from './fieldShader';

export const STREAM_VERTEX = /* glsl */ `
${AXIS_GLSL}
uniform highp sampler2D uPaths;
uniform float uTime;
uniform vec3 uShown;
uniform float uBase;
uniform vec2 uPixel;
attribute vec4 aSeed;
attribute vec3 aKind;
varying float vSide;
varying float vShown;
varying vec3 vTone;
const vec3 WARM = vec3(.98, .36, .06);
const vec3 WARM_HIGH = vec3(.95, .55, .26);
const vec3 COOL = vec3(.1, .4, 1.05);
const vec3 RING = vec3(1.25, .8, .3);
const float TAIL = .065;
const float RING_TAIL = .3;
vec4 tap(float point, float last) { return texelFetch(uPaths, ivec2(int(clamp(point, 0., last)), int(aKind.y)), 0); }
vec4 pathAt(float along) {
  float last = float(textureSize(uPaths, 0).x - 1);
  float at = along * last;
  float low = floor(at);
  float f = at - low;
  vec4 a = tap(low - 1., last);
  vec4 b = tap(low, last);
  vec4 c = tap(low + 1., last);
  vec4 d = tap(low + 2., last);
  return b + .5 * f * (c - a + f * (2. * a - 5. * b + 4. * c - d + f * (3. * (b - c) + d - a)));
}
vec3 flowAt(float along) {
  vec4 path = pathAt(along);
  vec3 off = (aSeed.xyz - .5) * 2. * path.w;
  return path.xyz + off * vec3(1., clamp(path.y / 2200., .1, .7), 1.);
}
vec3 ringAt(float along) {
  float y = 20. + aSeed.x * aSeed.x * uBase * .55;
  float r = max(uWhirl.y, radiusAt(y) + 30.) * (.9 + .5 * aSeed.y);
  float turn = aSeed.z * 6.2832 - along * 6.2832 * .8;
  return vec3(axisAt(y) + r * vec2(cos(turn), sin(turn)), y + along * uBase * .12).xzy;
}
void main() {
  bool ring = aKind.x > 1.5;
  float tail = ring ? RING_TAIL : TAIL * aKind.z;
  float pace = ring ? uWhirl.z / (max(uWhirl.y, 60.) * 6.2832 * .8) * .55 : 1. / aKind.z * .022;
  float head = fract(aSeed.w + uTime * pace) * (1. + tail);
  float along = head - tail * (1. - position.x);
  float inside = clamp(along, 0., 1.);
  vec3 here = ring ? ringAt(inside) : flowAt(inside);
  vec3 ahead = ring ? ringAt(inside + .004) : flowAt(min(inside + .006, 1.));
  vec3 before = ring ? here : flowAt(max(inside - .006, 0.));
  vec4 clip = projectionMatrix * viewMatrix * vec4(here, 1.);
  vec4 next = projectionMatrix * viewMatrix * vec4(ahead, 1.);
  vec4 last = projectionMatrix * viewMatrix * vec4(before, 1.);
  vec2 way = (next.xy / max(next.w, .1) - last.xy / max(last.w, .1)) / uPixel;
  way = normalize(way + vec2(1e-5, 0.));
  float body = smoothstep(0., .55, position.x) * smoothstep(1., .9, position.x);
  float wide = clamp((ring ? 9. : 46.) * projectionMatrix[1][1] / max(clip.w, 1.) / uPixel.y, 1.2, ring ? 2.4 : 3.2) * mix(.35, 1., body);
  clip.xy += vec2(-way.y, way.x) * position.y * wide * uPixel * clip.w;
  gl_Position = clip.w < 1. ? vec4(0., 0., 2., 1.) : clip;
  vSide = position.y;
  float span = ring ? smoothstep(4., 16., uWhirl.y * projectionMatrix[1][1] / max(clip.w, 1.) / uPixel.y) : 1.;
  float ends = span * smoothstep(0., .05, along) * smoothstep(1., .9, along);
  vShown = body * ends * (.45 + .55 * fract(aSeed.w * 7.3)) * (ring ? uShown.z : aKind.x > .5 ? uShown.y : uShown.x);
  vTone = ring ? RING : aKind.x > .5 ? COOL : mix(WARM, WARM_HIGH, smoothstep(5000., 11000., here.y));
}
`;

export const STREAM_FRAGMENT = /* glsl */ `
uniform sampler2D uOld;
uniform sampler2D uOldFar;
uniform vec2 uPixel;
varying float vSide;
varying float vShown;
varying vec3 vTone;
void main() {
  vec2 at = gl_FragCoord.xy * uPixel * .5;
  float away = 1. / gl_FragCoord.w;
  float far = texture2D(uOldFar, at).r * 1000.;
  float hidden = far > 0. ? texture2D(uOld, at).a * smoothstep(far, far + 260., away) : 0.;
  float soft = 1. - vSide * vSide;
  float share = vShown * soft * (1. - clamp(hidden, 0., 1.));
  if (share < .004) discard;
  gl_FragColor = vec4(vTone * share, share * .94);
}
`;
