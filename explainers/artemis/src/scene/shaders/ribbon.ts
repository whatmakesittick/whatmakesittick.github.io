import { OUTPUT_GLSL } from './glsl';

export const RIBBON_VERTEX = /* glsl */ `
attribute vec3 aBefore;
attribute vec3 aAfter;
attribute vec4 aTone;
attribute vec4 aLine;
attribute float aSide;
uniform vec2 uView;
uniform float uDots;
varying vec4 vTone;
varying vec4 vLine;
varying float vSide;
varying float vCore;
void main() {
  mat4 toClip = projectionMatrix * modelViewMatrix;
  vec4 here = toClip * vec4(position, 1.);
  vec4 before = toClip * vec4(aBefore, 1.);
  vec4 after_ = toClip * vec4(aAfter, 1.);
  vec2 run = (after_.xy / max(after_.w, .05) - before.xy / max(before.w, .05)) * uView;
  float long_ = length(run);
  vec2 along = long_ > 1e-4 ? run / long_ : vec2(1., 0.);
  float core = max(aLine.y, aLine.z * uView.y * projectionMatrix[1][1] * .5 / max(here.w, .05) / uDots);
  float reach = core * 4.5 + 1.;
  here.xy += vec2(-along.y, along.x) * aSide * reach * uDots / uView * 2. * here.w;
  vTone = aTone;
  vLine = aLine;
  vSide = aSide * reach;
  vCore = core;
  gl_Position = here;
}
`;

export const RIBBON_FRAGMENT = /* glsl */ `
uniform float uReached;
uniform float uTime;
uniform float uPower;
varying vec4 vTone;
varying vec4 vLine;
varying float vSide;
varying float vCore;
void main() {
  float away = abs(vSide);
  float coming = smoothstep(uReached - .0008, uReached + .0008, vLine.x) * step(-5., vLine.x);
  float core = 1. - smoothstep(vCore - .6, vCore + .6, away);
  float round_ = sqrt(max(0., 1. - pow(away / (vCore + .6), 2.)));
  float glow = exp(-away / max(vCore, .8) * 1.15);
  float dashed = vLine.w > 0. ? smoothstep(.02, .08, abs(fract(vLine.w * 1.) - .5) - .16) : 1.;
  float power = uPower * vTone.w * mix(1., mix(.3, dashed, step(.0001, vLine.w)), coming);
  vec3 light = vTone.rgb * (core * (.55 + .75 * round_) + glow * .22) + vec3(1., .96, .86) * core * pow(round_, 6.) * .12 * (1. - coming);
  gl_FragColor = vec4(light * power, 1.);
  ${OUTPUT_GLSL}
  gl_FragColor.a = core * power * .85;
}
`;
