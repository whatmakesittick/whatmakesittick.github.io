import { AIR } from '../../../theme';
import { vec } from '../../shaders/text';
import { lightFor } from '../developed';

export const PIXEL_GLSL = /* glsl */ `
uniform vec2 uPixel;
float pixelsOf(float metres, float deep) { return metres * projectionMatrix[1][1] / max(deep, 1.) / uPixel.y; }
vec2 wayOf(vec4 from, vec4 to) {
  vec2 way = (to.xy / max(to.w, .1) - from.xy / max(from.w, .1)) / uPixel;
  return normalize(way + vec2(1e-5, 0.));
}
`;

const TONES_GLSL = /* glsl */ `
const vec3 ARROW_TONE = ${vec(...lightFor(AIR.arrow))};
const vec3 LINE_TONE = ${vec(...lightFor('#e6edf2'))};
const vec3 ARROW_SHADE = ${vec(...lightFor('#9c917f'))};
`;

export const ARROW_VERTEX = /* glsl */ `
${PIXEL_GLSL}
attribute vec3 aFrom;
attribute vec4 aAlong;
varying vec2 vAt;
varying vec4 vShape;
varying float vPixel;
varying vec3 vSideWay;
varying vec3 vToEye;
varying vec3 vWay;
varying float vKind;
void main() {
  float long_ = length(aAlong.xyz);
  vec3 way = aAlong.xyz / max(long_, 1e-3);
  vec3 middle = aFrom + aAlong.xyz * .5;
  vec3 toEye = normalize(cameraPosition - middle);
  vec3 side = normalize(cross(way, toEye));
  float deep = (projectionMatrix * viewMatrix * vec4(middle, 1.)).w;
  float pixel = deep * uPixel.y / projectionMatrix[1][1];
  bool pole = aAlong.w > .5;
  float shaft = pole ? max(16., pixel * .8) : max(95., pixel * 2.3);
  float head = pole ? shaft : max(290., pixel * 7.);
  float tip = pole ? 0. : min(head * 2.1, long_ * .9);
  float pad = pixel * 2.5;
  float along = position.x * (long_ + 2. * pad) - pad;
  float across = position.y * (head + pad);
  vec3 p = aFrom + way * along + side * across;
  vAt = vec2(along, across);
  vShape = vec4(long_, shaft, head, tip);
  vPixel = pixel;
  vSideWay = side;
  vToEye = cross(side, way);
  vWay = way;
  vKind = aAlong.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}
`;

export const ARROW_FRAGMENT = /* glsl */ `
${TONES_GLSL}
uniform float uShare;
varying vec2 vAt;
varying vec4 vShape;
varying float vPixel;
varying vec3 vSideWay;
varying vec3 vToEye;
varying vec3 vWay;
varying float vKind;
const vec3 LAMP = vec3(-.55, .78, .3);
void main() {
  float along = vAt.x;
  float across = abs(vAt.y);
  float neck = vShape.x - vShape.w;
  float slope = vShape.z / max(vShape.w, 1.);
  bool onHead = along > neck;
  float half_ = onHead ? (vShape.x - along) * slope : vShape.y;
  float shaft = max(across - vShape.y, max(-along, along - neck));
  float cone = vShape.w > 0. ? max((across - (vShape.x - along) * slope) / sqrt(1. + slope * slope), neck - along) : 1e5;
  float gap = min(shaft, cone) / vPixel;
  float inside = smoothstep(.5, -.5, gap);
  float around = smoothstep(2.1, .6, gap);
  if (around <= 0.) discard;
  float v = clamp(vAt.y / max(half_, 1.), -1., 1.);
  vec3 n = normalize(vSideWay * v + vToEye * sqrt(max(1. - v * v, 0.)) + (onHead ? vWay * .4 : vec3(0.)));
  float lit = smoothstep(-.35, .75, dot(n, LAMP));
  vec3 tone = vKind > .5 ? ARROW_SHADE : mix(ARROW_SHADE, ARROW_TONE, lit);
  float share = max(inside, around * .42) * (vKind > .5 ? .75 : 1.) * uShare;
  gl_FragColor = vec4(mix(vec3(.02, .03, .05), tone, inside) * share, share);
}
`;

export const LINE_VERTEX = /* glsl */ `
${PIXEL_GLSL}
attribute vec3 aFrom;
attribute vec3 aTo;
attribute vec3 aLook;
varying vec3 vLook;
varying vec2 vAt;
void main() {
  vec4 from = projectionMatrix * viewMatrix * vec4(aFrom, 1.);
  vec4 to = projectionMatrix * viewMatrix * vec4(aTo, 1.);
  float least = 20.;
  float cut = clamp((least - from.w) / (to.w - from.w + 1e-4), 0., 1.);
  if (from.w < least) from = mix(from, to, cut);
  else if (to.w < least) to = mix(from, to, cut);
  vec2 way = wayOf(from, to);
  vec4 here = mix(from, to, position.x);
  float wide = aLook.x * .5 + 1.8;
  here.xy += vec2(-way.y, way.x) * position.y * wide * uPixel * here.w;
  gl_Position = max(from.w, to.w) < least ? vec4(0., 0., 2., 1.) : here;
  vLook = aLook;
  vAt = vec2(position.x, position.y * wide);
}
`;

export const LINE_FRAGMENT = /* glsl */ `
${TONES_GLSL}
uniform float uShare;
varying vec3 vLook;
varying vec2 vAt;
void main() {
  float half_ = vLook.x * .5;
  float away = abs(vAt.y) - half_;
  float core = smoothstep(.5, -.5, away);
  float share = uShare * vLook.y * max(core, .4 * smoothstep(1.8, 0., away));
  if (vLook.z > 0.) share *= step(fract(vAt.x * vLook.z), .55);
  if (share <= .01) discard;
  gl_FragColor = vec4(mix(vec3(.01, .02, .04), LINE_TONE, core) * share, share);
}
`;
