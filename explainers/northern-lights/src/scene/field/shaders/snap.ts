import { FIELD } from '../../../theme';
import { BESIDE_THE_EARTH, PLASMA_TONE, STRETCHED, f, tone } from './glsl';

export const JET_CYCLE_S = 190;

export interface JetPath {
  readonly start: number;
  readonly turns: number;
  readonly turnsAt: number;
  readonly ends: number;
  readonly endsAt: number;
  readonly awayPerSecond: number;
}

export const jetVertex = (path: JetPath) => /* glsl */ `
attribute vec4 aSeed;
attribute float aWay;
uniform float uSeconds;
uniform vec4 uKnot;
uniform float uSquare;
varying vec2 vAt;
varying vec3 vTone;
varying float vCore;
${STRETCHED}
${BESIDE_THE_EARTH}
${PLASMA_TONE}
float sheetAt(float x) { return -2.781 * tanh(abs(x) / 9.); }
float homeward(float age) {
  return age < ${f(path.turnsAt)}
    ? mix(${f(path.start)}, ${f(path.turns)}, age / ${f(path.turnsAt)})
    : mix(${f(path.turns)}, ${f(path.ends)}, min((age - ${f(path.turnsAt)}) / ${f(path.endsAt - path.turnsAt)}, 1.));
}
vec3 placeAt(float age) {
  float gone = aWay < 0. ? homeward(age) - ${f(path.start)} : age * ${f(path.awayPerSecond)};
  float x = (uKnot.x + gone) * uSquare;
  float open = 1. - exp(-abs(gone) * .16);
  float brakes = aWay < 0. ? smoothstep(12.5, 8.5, x) : 0.;
  float high = (aSeed.y * 2. - 1.) * mix(.1, 1.25 + brakes * .9, open);
  float aside = (aSeed.z * 2. - 1.) * mix(2.6, 5.5 + brakes * 2.5, open);
  high += .12 * sin(age * .13 + aSeed.w * 50.) * open;
  return vec3(x - brakes * .16 * (high * high + aside * aside * .2), sheetAt(x) + high, aside);
}
void main() {
  float age = mod(uSeconds - aSeed.x * ${f(JET_CYCLE_S)}, ${f(JET_CYCLE_S)});
  float born = step(0., uSeconds - age) * smoothstep(520., 260., uSeconds - age);
  float shown = born * smoothstep(0., 5., age) * smoothstep(${f(JET_CYCLE_S)}, ${f(JET_CYCLE_S * 0.72)}, age);
  if (shown < .004) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float lag = 6. + 20. * aSeed.w;
  vec3 head = placeAt(age);
  vec3 tail = placeAt(max(age - lag, 0.));
  mat4 toClip = projectionMatrix * modelViewMatrix;
  vec4 front = toClip * vec4(head, 1.);
  vec4 back = toClip * vec4(tail, 1.);
  vec4 here = mix(back, front, step(0., position.x));
  float core = max(.03 * pixelsAt(here.w), max(.55, uView.y / 1500.));
  vec2 run = (front.xy / front.w - back.xy / back.w) * uView;
  vec2 way = normalize(run + vec2(1e-6, 0.));
  float reach = core * 2.4 + .6;
  here.xy += (vec2(-way.y, way.x) * position.y * reach + way * position.x * core) / uView * 2. * here.w;
  vAt = vec2(position.x, position.y * reach);
  vCore = core;
  float fresh = exp(-age / 45.);
  vTone = plasmaTone(.5 + 1.7 * fresh) * shown * (.45 + 1.1 * aSeed.w) * clearOfTheEarth(head);
  gl_Position = here;
}
`;

export const JET_FRAGMENT = /* glsl */ `
varying vec2 vAt;
varying vec3 vTone;
varying float vCore;
void main() {
  float away = vAt.y / vCore;
  float along = vAt.x * .5 + .5;
  gl_FragColor = vec4(vTone * exp(-away * away * 1.2) * along * along * smoothstep(1., .8, along) * 1.5, 1.);
}
`;

export const SPARK_REACH = 6.5;

export const SPARK_VERTEX = /* glsl */ `
uniform vec4 uKnot;
varying vec2 vAt;
void main() {
  vAt = position.xy * ${f(SPARK_REACH)};
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vec3(uKnot.xy + vAt, 0.), 1.);
}
`;

export const SPARK_FRAGMENT = /* glsl */ `
uniform vec4 uKnot;
varying vec2 vAt;
void main() {
  float r = length(vAt);
  float lean = .36;
  vec2 along = vec2(cos(lean), sin(lean));
  vec2 folded = abs(vAt);
  float across = abs(folded.x * along.y - folded.y * along.x);
  float down = dot(folded, along);
  float thin = .035 + .035 * down;
  float ray = exp(-across * across / (thin * thin)) * exp(-down / 1.5) * smoothstep(${f(SPARK_REACH)}, 3., r);
  float core = exp(-r * r * 9.);
  float line = exp(-abs(vAt.y) * 26.) * exp(-abs(vAt.x) / 1.9) * .35;
  gl_FragColor = vec4(${tone(FIELD.snap)} * uKnot.z * (ray * 1.5 + core * 5. + line), 1.);
}
`;

export const MARK_VERTEX = /* glsl */ `
attribute vec4 aCraft;
attribute float aFelt;
uniform float uSeconds;
varying vec2 vAt;
varying vec3 vRings;
uniform vec2 uView;
void main() {
  vec4 here = projectionMatrix * modelViewMatrix * vec4(aCraft.xyz, 1.);
  float size = max(uView.y * .0145, projectionMatrix[1][1] * uView.y * .5 / here.w * .5);
  float since = uSeconds - aFelt;
  float wave = since < 0. || aFelt < 0. ? 0. : 1. - exp(-since / 22.);
  float spread = mix(1.35, 5., wave);
  float fades = since < 0. || aFelt < 0. ? 0. : exp(-since / 19.);
  float reach = 6.;
  vAt = position.xy * reach;
  vRings = vec3(spread, fades, size);
  here.xy += position.xy * reach * size / uView * 2. * here.w;
  gl_Position = here;
}
`;

export const MARK_FRAGMENT = /* glsl */ `
uniform float uShown;
varying vec2 vAt;
varying vec3 vRings;
float ringOf(float r, float at, float wide) {
  float soft = 1. / vRings.z;
  return smoothstep(wide + soft, wide, abs(r - at));
}
void main() {
  float r = length(vAt);
  float mark = ringOf(r, 1.35, .045) * .6;
  float wave = ringOf(r, vRings.x, .06) * vRings.y * 1.6 + exp(-abs(r - vRings.x) * 3.) * vRings.y * .25 * step(r, vRings.x + .6);
  gl_FragColor = vec4((${tone(FIELD.probe)} * mark + ${tone(FIELD.snap)} * wave) * uShown, 1.);
}
`;

export const BODY_VERTEX = /* glsl */ `
attribute vec3 aAt;
uniform float uSize;
uniform vec2 uView;
varying vec3 vOut;
varying vec3 vLocal;
void main() {
  vOut = normal;
  vLocal = position;
  float pixels = projectionMatrix[1][1] * uView.y * .5 / (projectionMatrix * modelViewMatrix * vec4(aAt, 1.)).w;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(aAt + position * max(uSize, uView.y * .0125 / pixels), 1.);
}
`;

export const BODY_FRAGMENT = /* glsl */ `
uniform float uShown;
varying vec3 vOut;
varying vec3 vLocal;
void main() {
  vec3 n = normalize(vOut);
  float sun = max(-n.x, 0.);
  float side = step(abs(n.y), .5);
  float band = smoothstep(.2, .16, abs(vLocal.y));
  vec3 skin = mix(vec3(.78, .6, .3), mix(vec3(.5, .5, .52), vec3(.05, .09, .3), band), side);
  gl_FragColor = vec4(skin * (sun * 2.4 + .22 + .3 * max(n.z, 0.)), uShown);
}
`;

export const BOOM_VERTEX = /* glsl */ `
attribute vec3 aAt;
attribute vec3 aWay;
uniform float uSize;
varying vec2 vAt;
varying float vWide;
${STRETCHED}
void main() {
  mat4 toClip = projectionMatrix * modelViewMatrix;
  float shown = max(uSize, uView.y * .0125 / pixelsAt((toClip * vec4(aAt, 1.)).w));
  vec4 from = toClip * vec4(aAt + aWay * shown * .3, 1.);
  vec4 to = toClip * vec4(aAt + aWay * shown, 1.);
  vWide = max(uView.y / 1100., .55);
  vAt = vec2(position.x * .5 + .5, position.y * (vWide + 1.));
  gl_Position = widened(position.x < 0. ? from : to, from, to, position.y, vWide + 1.);
}
`;

export const BOOM_FRAGMENT = /* glsl */ `
uniform float uShown;
varying vec2 vAt;
varying float vWide;
void main() {
  float tip = smoothstep(.93, .97, vAt.x);
  gl_FragColor = vec4(vec3(.62, .7, .82) * smoothstep(vWide + .5, vWide - .5, abs(vAt.y)) * (.55 + tip) * uShown, 1.);
}
`;
