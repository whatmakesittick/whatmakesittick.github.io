import { STANDPOINT } from '../../../model';
import { FLOOR } from '../../framing';
import { TRUE_SUN } from '../constants';
import { TONES } from '../finishes';
import { AIR_GLSL, AMBIENT_GLSL, TONE_GLSL } from './air';
import { f, toneOf } from './glsl';
import { SHADE_GLSL } from './shade';

const lookTurn = (FLOOR.azimuthDeg * Math.PI) / 180;
const LEAVES_AT = [Math.sin(lookTurn) * FLOOR.awayM, -Math.cos(lookTurn) * FLOOR.awayM];

export const FLOOR_VERTEX = /* glsl */ `
varying vec3 vAt;
varying vec2 vSlab;
void main() {
  vSlab = position.xz;
  vec4 world = modelMatrix * vec4(position, 1.);
  vAt = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const FLOOR_FRAGMENT = /* glsl */ `
varying vec3 vAt;
varying vec2 vSlab;
uniform sampler2D uNoise;
uniform vec3 uMoon;
uniform vec4 uRods[RODS * 2];
uniform vec4 uAmong;
uniform float uTime;
uniform float uBite;
uniform float uDapple;
${TONE_GLSL}
${AIR_GLSL}
${AMBIENT_GLSL}
${SHADE_GLSL}
const float GAP_M = ${f(STANDPOINT.gapHeightM)};
const float TRUE_SUN = ${f(TRUE_SUN)};
const vec2 LEAVES = vec2(${LEAVES_AT.map(f).join(', ')});
vec4 dice(vec2 cell) {
  vec4 p = fract(cell.xyxy * vec4(.1031, .103, .0973, .1099));
  p += dot(p, p.wzxy + 33.33);
  return fract((p.xxyz + p.yzzw) * p.zywx);
}
float leafAt(vec2 p, float turn, float size) {
  float c = cos(turn);
  float s = sin(turn);
  p = vec2(p.x * c + p.y * s, -p.x * s + p.y * c) / size;
  float angle = atan(p.x, p.y);
  float lobes = .5 + .5 * pow(abs(cos(angle * 2.5)), .7) * (1. - .28 * abs(angle) / PI);
  return (length(p) - lobes) * size;
}
float rodShade(vec3 at) {
  float shade = 0.;
  if (length(cross(uAmong.xyz - at, uSun)) > uAmong.w) return shade;
  for (int count = 0; count < RODS; count++) {
    vec4 a = uRods[count * 2];
    vec4 b = uRods[count * 2 + 1];
    vec3 along = b.xyz - a.xyz;
    vec3 off = at - a.xyz;
    float size = dot(along, along);
    float lean = dot(along, uSun);
    float below = size - lean * lean;
    float share = clamp((dot(along, off) - lean * dot(uSun, off)) / max(below, 1e-5), 0., 1.);
    float run = dot(a.xyz + along * share - at, uSun);
    float miss = length(at + uSun * run - a.xyz - along * share);
    float soft = .004 + max(run, 0.) * uSoft;
    shade = max(shade, (1. - smoothstep(a.w - soft, a.w + soft, miss)) * step(0., run));
  }
  return shade;
}
vec2 dappled(vec2 at) {
  float run = GAP_M / uSun.y;
  vec2 through_ = at + uSun.xz / uSun.y * GAP_M;
  vec3 right = normalize(vec3(-uSun.z, 0., uSun.x));
  vec3 up = cross(right, uSun);
  float scale = 1. / (run * TRUE_SUN);
  float region = length((at - LEAVES) * vec2(.8, 1.)) + (textureLod(uNoise, at * .16, 0.).b - .5) * 1.6;
  float shut = 1. - smoothstep(1.35, 1.65, region);
  float open = 0.;
  float soft = run * TRUE_SUN * max(uSoft / TRUE_SUN, .12);
  for (int count = 0; count < 9 && shut < .999; count++) {
    vec2 cell = floor(through_ / .3) + vec2(count % 3 - 1, count / 3 - 1);
    vec4 roll = dice(cell + 7.);
    vec2 to = through_ - (cell + .2 + .6 * roll.xy) * .3;
    float grown = 1. - smoothstep(1.75, 2.15, region);
    float leaf = leafAt(to, roll.z * 6.28 + .03 * sin(uTime * .8 + roll.w * 6.), (.15 + .07 * roll.w) * grown);
    shut = max(shut, (1. - smoothstep(-soft, soft, leaf)) * step(.01, grown));
  }
  for (int count = 0; count < 9; count++) {
    vec2 cell = floor(through_ / CELL) + vec2(count % 3 - 1, count / 3 - 1);
    vec4 roll = dice(cell);
    float dense = textureLod(uNoise, cell * CELL * .42, 0.).b * .7 + textureLod(uNoise, cell * CELL * 1.7 + .5, 0.).a * .3;
    if (roll.z > smoothstep(.36, .56, dense) * .97 + .03) continue;
    vec2 gap = (cell + roll.xy) * CELL + .003 * vec2(sin(uTime * .9 + roll.x * 40.), cos(uTime * .7 + roll.y * 40.));
    vec2 off = gap - through_;
    vec3 aside = vec3(off.x, 0., off.y);
    vec2 q = vec2(dot(aside, right), dot(aside, up)) * scale;
    float blur = .06 + .13 * roll.w * roll.w;
    float face = 1. - smoothstep(1. - blur, 1. + blur, length(q));
    float bite = smoothstep(uMoon.z - blur, uMoon.z + blur, length(q - uMoon.xy));
    open += face * bite * (.42 + .5 * roll.w);
  }
  return vec2(shut, open);
}
void main() {
  vec3 to = cameraPosition - vAt;
  float far = length(to);
  vec2 slab = vSlab / vec2(.92, .61);
  float row = floor(slab.y);
  slab.x += .5 * mod(row, 2.) + .17 * sin(row * 5.1);
  vec2 cell = fract(slab);
  vec4 roll = dice(floor(slab) + 40.);
  vec4 coarse = texture2D(uNoise, vSlab * .11 + roll.xy);
  vec4 fine = texture2D(uNoise, vSlab * .83 + roll.zw);
  vec4 grit = texture2D(uNoise, vSlab * 3.1);
  vec2 gap = min(cell, 1. - cell) * vec2(.92, .61);
  float joint = smoothstep(.004, .012, min(gap.x, gap.y) + (fine.b - .5) * .012);
  vec3 tone = ${toneOf(TONES.slab)} * (.8 + .24 * roll.x) * (.78 + .44 * coarse.b) * (.86 + .28 * fine.b) * (.9 + .2 * grit.a);
  tone *= 1. - .35 * smoothstep(.64, .74, grit.b) * smoothstep(.45, .6, fine.a);
  tone = mix(${toneOf(TONES.joint)} * .6, tone, joint);
  vec3 n = normalize(vec3((fine.r - .5) * .22 + (grit.r - .5) * .3, 1., (fine.g - .5) * .22 + (grit.g - .5) * .3));
  float reach = 1. - wallShade(vAt);
  bool under = distance(vAt.xz, LEAVES) < 3.2;
  if (reach > 0.) reach *= 1. - rodShade(vAt);
  if (under && reach > 0.) {
    vec2 spots = dappled(vAt.xz);
    float lit = min(spots.y * uBite, 1.2);
    reach *= 1. - spots.x * (1. - lit * .9);
  }
  float sky = under ? .8 : 1.;
  vec3 shadeTone = aroundAt(n);
  shadeTone = mix(vec3(dot(shadeTone, vec3(.25, .62, .13))), shadeTone, .7) * 1.25;
  vec3 light = tone * (uSunTone * uLeft * reach * max(dot(n, uSun), 0.) / PI + shadeTone * sky);
  gl_FragColor = vec4(seen(light * (1. + .8 * uDapple)), 1.);
  #include <colorspace_fragment>
}
`;
