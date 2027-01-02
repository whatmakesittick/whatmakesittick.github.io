import { vec } from '../../shaders/text';
import { lightFor } from '../developed';
import { PIXEL_GLSL } from './airShader';

const RING_GLSL = /* glsl */ `
uniform vec4 uRing;
uniform float uGround;
uniform float uFast;
vec3 onRing(float angle, float r, float up) {
  return vec3(uRing.z + r * cos(angle), uGround + up, uRing.w - r * sin(angle));
}
vec3 outward(float angle) { return vec3(cos(angle), 0., -sin(angle)); }
float standing() { return smoothstep(70., 320., uRing.y); }
`;

const TALL_GLSL = /* glsl */ `
float tallM() {
  vec4 middle = projectionMatrix * viewMatrix * vec4(uRing.z, uGround, uRing.w, 1.);
  return max(uRing.y, middle.w * uPixel.y / projectionMatrix[1][1] * 15.);
}
`;

const TONES_GLSL = /* glsl */ `
const vec3 COOLED = ${vec(...lightFor('#eaf1f8'))};
const vec3 PALE = ${vec(...lightFor('#f1eee4'))};
const vec3 FASTEST = ${vec(...lightFor('#f7e7a8'))};
const vec3 COOLED_VEIL = vec3(.27, .62, 1.3);
const vec3 PALE_VEIL = vec3(.75, .74, .68);
const vec3 FASTEST_VEIL = vec3(1.05, .68, .12);
vec3 blend(vec3 first, vec3 middle, vec3 last, float share) {
  return mix(mix(first, middle, min(share * 2., 1.)), last, max(share * 2. - 1., 0.));
}
vec3 toneOf(float fast) { return blend(COOLED, PALE, FASTEST, fast); }
vec3 veilOf(float fast) { return blend(COOLED_VEIL, PALE_VEIL, FASTEST_VEIL, fast); }
`;

export const BAND_VERTEX = /* glsl */ `
${RING_GLSL}
${PIXEL_GLSL}
${TALL_GLSL}
varying vec2 vAt;
varying vec3 vP;
varying vec3 vN;
void main() {
  float angle = position.x * 6.28319;
  float drawn = smoothstep(.72, 1.3, position.y) * uFast;
  float up = position.y * tallM();
  vP = onRing(angle, uRing.x * (1. - .34 * drawn), up);
  vN = outward(angle);
  vAt = vec2(position.x, position.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}
`;

export const BAND_FRAGMENT = /* glsl */ `
${RING_GLSL}
${TONES_GLSL}
uniform highp sampler3D uNoise;
uniform float uTurned;
varying vec2 vAt;
varying vec3 vP;
varying vec3 vN;
void main() {
  vec3 d = normalize(vP - cameraPosition);
  float facing = abs(dot(d, normalize(vN)));
  float along = vAt.x - uTurned;
  float metres = vAt.y * uRing.y;
  float wisps = texture(uNoise, vec3(along * 2., metres / 420., .3)).g;
  float fine = texture(uNoise, vec3(along * 6., metres / 130., .7)).g;
  float streak = smoothstep(.44, .7, wisps * .6 + fine * .4);
  float low = exp(-vAt.y * 5.);
  float top = 1. - smoothstep(mix(.86, .7, uFast), mix(1., 1.28, uFast), vAt.y);
  float solid = mix(.42, .24, standing());
  float veil = (solid + .28 * streak + .1 * low) / max(facing, .45);
  veil *= mix(1., .55, step(0., dot(d, vN))) * top;
  float share = clamp(veil, 0., 1.);
  gl_FragColor = vec4(veilOf(uFast) * share, share * .95);
}
`;

export const FLOW_VERTEX = /* glsl */ `
${RING_GLSL}
${PIXEL_GLSL}
${TALL_GLSL}
uniform float uTurned;
uniform float uLong;
attribute vec2 aMark;
varying vec2 vAt;
varying vec2 vShape;
varying vec3 vSizes;
varying float vFront;
void main() {
  float r = uRing.x;
  float up = tallM() * mix(.5, .08 + .84 * aMark.y, standing());
  float from = (aMark.x + uTurned) * 6.28319;
  vec3 middle = onRing(from + uLong * .5 / r, r, up);
  float deep = (projectionMatrix * viewMatrix * vec4(middle, 1.)).w;
  float pixel = deep * uPixel.y / projectionMatrix[1][1];
  float head = max(50., pixel * 10.);
  float shaft = max(17., pixel * 3.2);
  float tip = min(head * 1.9, uLong * .6);
  float pad = pixel * 3.2;
  float s = position.x * (uLong + 2. * pad) - pad;
  float climb = .16 * uFast;
  vec3 p = onRing(from + s / r, r, up + s * climb);
  vec3 q = onRing(from + (s + 2.) / r, r, up + (s + 2.) * climb);
  vec4 here = projectionMatrix * viewMatrix * vec4(p, 1.);
  vec4 next = projectionMatrix * viewMatrix * vec4(q, 1.);
  vec2 way = wayOf(here, next);
  float across = position.y * (head + pad);
  here.xy += vec2(-way.y, way.x) * across / pixel * uPixel * here.w;
  gl_Position = here.w < 1. ? vec4(0., 0., 2., 1.) : here;
  vAt = vec2(s, across);
  vShape = vec2(uLong, tip);
  vSizes = vec3(shaft, head, pixel);
  vFront = smoothstep(.2, -.2, dot(outward(from + s / r), normalize(p - cameraPosition)));
}
`;

export const FLOW_FRAGMENT = /* glsl */ `
${RING_GLSL}
${TONES_GLSL}
varying vec2 vAt;
varying vec2 vShape;
varying vec3 vSizes;
varying float vFront;
void main() {
  float across = abs(vAt.y);
  float left_ = vShape.x - vAt.x;
  float slope = vSizes.y / vShape.y;
  float neck = vShape.x - vShape.y;
  bool onHead = vAt.x > neck;
  float half_ = vSizes.x * mix(.45, 1., smoothstep(0., neck, vAt.x));
  float shaft = max(across - half_, max(-vAt.x, vAt.x - neck));
  float cone = max((across - left_ * slope) / sqrt(1. + slope * slope), neck - vAt.x);
  float gap = min(shaft, cone) / vSizes.z;
  float inside = smoothstep(.5, -.5, gap);
  float around = smoothstep(3., .6, gap);
  if (around <= 0.) discard;
  float v = clamp(vAt.y / max(onHead ? left_ * slope : half_, 1.), -1., 1.);
  float lit = smoothstep(-.9, .7, v + .4);
  float begins = smoothstep(0., vShape.x * .4, vAt.x);
  vec3 tone = toneOf(uFast) * mix(.4, 1., lit) * mix(.5, 1., vFront);
  float share = max(inside, around * .7) * mix(.3, 1., begins) * mix(.45, 1., vFront);
  gl_FragColor = vec4(mix(vec3(.01, .02, .04), tone, inside) * share, share);
}
`;

export const OUTLINE_VERTEX = /* glsl */ `
${RING_GLSL}
${PIXEL_GLSL}
uniform vec2 uStart;
attribute float aKind;
varying float vSide;
varying float vAlong;
varying float vShown;
void main() {
  float u = position.x;
  vec3 p;
  vec3 q;
  if (aKind < .5) {
    p = onRing(u * 6.28319, uStart.x, 4.);
    q = onRing(u * 6.28319 + .02, uStart.x, 4.);
    vAlong = u * 72.;
    vShown = mix(.3, .85, smoothstep(20., 110., uStart.x - uRing.x));
  } else {
    float gone = uStart.x - uRing.x;
    p = onRing(uStart.y, uStart.x - gone * u, 4.);
    q = onRing(uStart.y, uStart.x - gone * u - 4., 4.);
    vAlong = .25;
    vShown = .7 * smoothstep(20., 90., gone);
  }
  vec4 here = projectionMatrix * viewMatrix * vec4(p, 1.);
  vec4 next = projectionMatrix * viewMatrix * vec4(q, 1.);
  vec2 way = wayOf(here, next);
  float wide = max(pixelsOf(5., here.w), 1.5);
  here.xy += vec2(-way.y, way.x) * position.y * wide * uPixel * here.w;
  gl_Position = here.w < 1. || vShown <= 0. ? vec4(0., 0., 2., 1.) : here;
  vSide = position.y;
}
`;

export const OUTLINE_FRAGMENT = /* glsl */ `
${RING_GLSL}
${TONES_GLSL}
varying float vSide;
varying float vAlong;
varying float vShown;
void main() {
  float soft = max(fwidth(vAlong) * 1.5, .001);
  float dash = smoothstep(.0, soft, fract(vAlong)) * smoothstep(.62 + soft, .62, fract(vAlong));
  float share = vShown * dash * (1. - vSide * vSide);
  if (share <= .01) discard;
  gl_FragColor = vec4(PALE * share, share);
}
`;

export const DUST_VERTEX = /* glsl */ `
${RING_GLSL}
attribute float aShell;
varying vec3 vAt;
void main() {
  float angle = position.x * 6.28319;
  float r = uRing.x * (1. + .22 * aShell + .55 * position.y * position.y);
  vec3 p = onRing(angle, r, position.y * (270. - 50. * aShell) * (.4 + .6 * uFast) - 6.);
  vAt = vec3(position.x, position.y, aShell);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}
`;

export const DUST_FRAGMENT = /* glsl */ `
${RING_GLSL}
uniform highp sampler3D uNoise;
uniform float uTurned;
varying vec3 vAt;
const vec3 DUST = ${vec(...lightFor('#bfa27c'))};
void main() {
  float along = vAt.x - uTurned * (1. - .18 * vAt.z);
  float big = texture(uNoise, vec3(along * 3., vAt.y * .45 - uTurned * .5, vAt.z * .37)).g;
  float fine = texture(uNoise, vec3(along * 9., vAt.y * 1.3 - uTurned, vAt.z * .61)).g;
  float body = big * .65 + fine * .35;
  float top = mix(.12, .62, vAt.y);
  float share = smoothstep(top, top + .3, body) * (1. - smoothstep(.5, 1., vAt.y));
  share *= uFast * .7;
  if (share <= .004) discard;
  gl_FragColor = vec4(DUST * mix(.45, 1.15, body) * share, share);
}
`;
