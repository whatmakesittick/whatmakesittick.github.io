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

const RING_GLSL = /* glsl */ `
uniform vec4 uRing;
uniform float uGround;
uniform float uNear;
vec3 onRing(float angle, float r, float up) {
  return vec3(uRing.z + r * cos(angle), uGround + up, uRing.w - r * sin(angle));
}
`;

const TONES_GLSL = /* glsl */ `
const vec3 RING_TONE = ${vec(...lightFor(AIR.ring))};
const vec3 ARROW_TONE = ${vec(...lightFor(AIR.arrow))};
const vec3 ARROW_SHADE = ${vec(...lightFor('#9c917f'))};
`;

export const BAND_VERTEX = /* glsl */ `
${RING_GLSL}
varying vec2 vAt;
varying vec3 vP;
varying vec3 vN;
varying float vBack;
void main() {
  float angle = uNear + (position.x - .5) * 6.28319;
  vP = onRing(angle, uRing.x, position.y * uRing.y);
  vN = vec3(cos(angle), 0., -sin(angle));
  vAt = vec2((position.x - .5) * 6.28319 * uRing.x, position.y * uRing.y);
  vBack = abs(position.x - .5) * 2.;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}
`;

export const BAND_FRAGMENT = /* glsl */ `
${TONES_GLSL}
uniform highp sampler3D uNoise;
uniform vec4 uRing;
uniform float uPhase;
varying vec2 vAt;
varying vec3 vP;
varying vec3 vN;
varying float vBack;
void main() {
  vec3 d = normalize(vP - cameraPosition);
  float facing = abs(dot(d, normalize(vN)));
  float along = vAt.x - uPhase;
  float wisps = texture(uNoise, vec3(along / 2600., vAt.y / 310., .3)).g;
  float fine = texture(uNoise, vec3(along / 900., vAt.y / 90., .7)).g;
  float streak = mix(smoothstep(.44, .72, wisps * .6 + fine * .4), .3, smoothstep(.82, .98, vBack));
  float high = vAt.y / uRing.y;
  float line_ = max(fwidth(vAt.y), .01);
  float rim = smoothstep(line_ * 2.4, line_ * .8, min(vAt.y, uRing.y - vAt.y));
  float glow = exp(-(uRing.y - vAt.y) / (uRing.y * .16)) * .5 + exp(-vAt.y / (uRing.y * .1)) * .25;
  float veil = .05 + .2 * streak + .22 * glow;
  veil /= max(facing, .28);
  veil *= mix(1., .62, step(0., dot(d, vN))) * mix(1., .82, high);
  float share = clamp(veil + rim * .8, 0., 1.);
  gl_FragColor = vec4(RING_TONE * share, share * .6);
}
`;

export const PARCEL_VERTEX = /* glsl */ `
${RING_GLSL}
${PIXEL_GLSL}
uniform float uPhase;
uniform float uGap;
attribute vec2 aMark;
varying float vSide;
varying float vShown;
varying float vAlong;
void main() {
  float r = uRing.x;
  float head = (aMark.x + fract(aMark.y * .382)) * uGap + uPhase;
  float tail = uGap * .56;
  float s = head - tail * (1. - position.x);
  float up = 27. + aMark.y * 118.;
  float fits = smoothstep(up - 20., up + 30., uRing.y);
  up = min(up, uRing.y * .5 + aMark.y * 118.);
  float half_ = 3.14159 * r;
  float shown = smoothstep(half_ - 20., half_ - uGap * .9, abs(head - tail * .5)) * fits;
  vec4 here = projectionMatrix * viewMatrix * vec4(onRing(uNear + s / r, r * 1.004, up), 1.);
  vec4 next = projectionMatrix * viewMatrix * vec4(onRing(uNear + (s + 3.) / r, r * 1.004, up), 1.);
  vec2 way = wayOf(here, next);
  float x = position.x;
  float shape = x < .7 ? .22 + .16 * x : (1. - x) / .3;
  float wide = max(pixelsOf(13., here.w), 3.4) * shape;
  here.xy += vec2(-way.y, way.x) * position.y * wide * uPixel * here.w;
  gl_Position = shown <= 0. || here.w < 1. ? vec4(0., 0., 2., 1.) : here;
  vSide = position.y;
  vAlong = x;
  vec3 out_ = onRing(uNear + s / r, 1., 0.) - onRing(0., 0., 0.);
  vShown = shown * mix(.4, 1., step(dot(out_, onRing(uNear + s / r, r, up) - cameraPosition), 0.));
}
`;

export const PARCEL_FRAGMENT = /* glsl */ `
${TONES_GLSL}
varying float vSide;
varying float vShown;
varying float vAlong;
void main() {
  float share = vShown * smoothstep(0., .6, vAlong);
  gl_FragColor = vec4(mix(RING_TONE, vec3(1.9, 1.8, 1.5), .65 * vAlong) * share, share);
}
`;

export const TRACK_VERTEX = /* glsl */ `
${RING_GLSL}
${PIXEL_GLSL}
uniform vec2 uReach;
attribute float aKind;
varying float vShown;
varying float vSide;
float radiusOn(float u) { return mix(uReach.x, uRing.x, u); }
float angleOn(float r) { return uNear + 1.1 + 5.2 * log(uReach.x / r); }
vec3 trackAt(float u) {
  float r = radiusOn(u);
  float up = .5 * uReach.y * (uReach.x / r) * (uReach.x / r);
  return onRing(angleOn(r), r, up);
}
void main() {
  float u = position.x;
  vec3 p;
  vec3 q;
  if (aKind < .5) {
    p = trackAt(u);
    q = trackAt(min(u + .004, 1.004));
    vShown = smoothstep(0., .12, u) * .75 * smoothstep(0., 60., uReach.x - uRing.x);
  } else {
    float r = uReach.x * aKind;
    p = onRing(u * 6.28319, r, 5.);
    q = onRing(u * 6.28319 + .02, r, 5.);
    vShown = .3 * smoothstep(0., 40., r - uRing.x);
  }
  vec4 here = projectionMatrix * viewMatrix * vec4(p, 1.);
  vec4 next = projectionMatrix * viewMatrix * vec4(q, 1.);
  vec2 way = wayOf(here, next);
  float wide = max(pixelsOf(aKind < .5 ? 5. : 3., here.w), 1.1);
  here.xy += vec2(-way.y, way.x) * position.y * wide * uPixel * here.w;
  gl_Position = here.w < 1. || vShown <= 0. ? vec4(0., 0., 2., 1.) : here;
  vSide = position.y;
}
`;

export const TRACK_FRAGMENT = /* glsl */ `
${TONES_GLSL}
varying float vShown;
varying float vSide;
void main() {
  float share = vShown * (1. - vSide * vSide);
  gl_FragColor = vec4(RING_TONE * share, share * .8);
}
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
  float share = max(inside, around * .42) * (vKind > .5 ? .75 : 1.);
  gl_FragColor = vec4(mix(vec3(.02, .03, .05), tone, inside) * share, share);
}
`;
