import { TABLE } from '../../../model';
import { BEND_KM, FOOT_KM } from '../constants';
import { RAY_RANGE } from '../rays';

export const STRAND_VERTEX = /* glsl */ `
#define NEAREST 1.
#define SHORTEST 2.5
attribute vec4 aFoot, aRise, aNextFoot, aNextRise;
uniform mat4 uClip;
uniform vec3 uEye;
uniform vec2 uSize;
uniform float uFocal;
uniform float uTexels;
uniform float uShimmer;
uniform vec4 uStrands[STRANDS];
uniform vec4 uReach[STRANDS];
flat varying vec3 vFirst;
flat varying vec3 vSecond;
flat varying vec4 vAlong;
flat varying vec4 vStrand;
flat varying vec3 vRise;
flat varying vec2 vHem;
varying vec3 vWay;
varying float vKm;
varying float vThick;
varying float vPacked;

vec4 clipOf(vec3 place) {
  return uClip * vec4(place - uEye, 1.);
}
void column(vec3 foot, vec3 rise, vec2 span, out vec2 heights, out vec4 low, out vec4 high) {
  low = clipOf(foot + rise * (span.x - FOOT));
  high = clipOf(foot + rise * (span.y - FOOT));
  heights = span;
  if (low.w < NEAREST && high.w > NEAREST) {
    float t = (NEAREST - low.w) / (high.w - low.w);
    low = mix(low, high, t);
    heights.x = mix(span.x, span.y, t);
  } else if (high.w < NEAREST && low.w > NEAREST) {
    float t = (NEAREST - low.w) / (high.w - low.w);
    high = mix(low, high, t);
    heights.y = mix(span.x, span.y, t);
  }
}
vec2 onPicture(vec4 clip) {
  return (clip.xy / clip.w * .5 + .5) * uSize;
}
vec3 lineOf(vec2 low, vec2 high, out vec2 aside) {
  vec2 way = high - low;
  float reach = length(way);
  way = reach > 1e-4 ? way / reach : vec2(0., 1.);
  aside = vec2(way.y, -way.x);
  return vec3(aside, -dot(aside, low));
}
void main() {
  float which = floor(aFoot.w);
  float nextWhich = floor(aNextFoot.w);
  int strand = int(which);
  vec4 look = uStrands[strand];
  vec4 span = uReach[strand];
  vec2 heights, nextHeights;
  vec4 low, high, nextLow, nextHigh;
  column(aFoot.xyz, aRise.xyz, span.xy, heights, low, high);
  column(aNextFoot.xyz, aNextRise.xyz, span.xy, nextHeights, nextLow, nextHigh);
  gl_Position = vec4(0., 0., 0., -1.);
  if (which != nextWhich || aRise.w + aNextRise.w <= 0. || min(max(low.w, high.w), max(nextLow.w, nextHigh.w)) < NEAREST) return;
  vec2 a = onPicture(low), b = onPicture(high), c = onPicture(nextLow), d = onPicture(nextHigh);
  float tall = distance(a, b);
  float squeezed = min(tall / SHORTEST, 1.);
  vec2 aside, nextAside;
  vFirst = lineOf(a, b, aside);
  vSecond = lineOf(c, d, nextAside);
  vec2 middle = (c + d) * .5;
  float side = dot(vFirst, vec3(middle, 1.)) >= 0. ? 1. : -1.;
  bool second = position.x > .5;
  bool upper = position.y > .5;
  vec4 clip = second ? (upper ? nextHigh : nextLow) : (upper ? high : low);
  vKm = second ? (upper ? nextHeights.y : nextHeights.x) : (upper ? heights.y : heights.x);
  vec3 foot = second ? aNextFoot.xyz : aFoot.xyz;
  vRise = aRise.xyz;
  vWay = foot + (second ? aNextRise.xyz : aRise.xyz) * (vKm - FOOT) - uEye;
  float scale = uFocal / max(length(vWay), 1.);
  float thick = max(look.x * scale, LEAST);
  float reach = distance(aFoot.xyz, aNextFoot.xyz) * scale;
  vThick = thick;
  vPacked = reach / thick;
  vec2 grow = (second ? nextAside * side : -aside * side) * (thick * .5 + .7);
  vec2 along = second ? vec2(-nextAside.y, nextAside.x) : vec2(-aside.y, aside.x);
  grow += along * (upper ? .5 : -.5) * max(SHORTEST - tall, 0.);
  clip.xy += grow * 2. / uSize * clip.w;
  float u = fract(aFoot.w), next = fract(aNextFoot.w);
  float texels = abs(next - u) * uTexels;
  float across = max(abs(dot(vFirst, vec3(middle, 1.))), thick);
  vAlong = vec4(u, next, log2(max(texels / max(across, .5), 1.)), (which + .5) / float(STRANDS));
  float shimmer = 1. + SHIMMER * look.z * sin(u * 190. + uShimmer * 5.) * sin(u * 71. - uShimmer * 3.1);
  vStrand = vec4(look.y, look.z, look.w, (aRise.w + aNextRise.w) * .5 * span.z * shimmer * squeezed);
  vHem = vec2(span.x, span.w);
  gl_Position = vec4(clip.xy, 0., clip.w);
}
`;

export const STRAND_FRAGMENT = /* glsl */ `
uniform sampler2D uTable, uRays;
uniform mat4 uTints;
uniform vec4 uGlobe;
uniform float uLift;
flat varying vec3 vFirst;
flat varying vec3 vSecond;
flat varying vec4 vAlong;
flat varying vec4 vStrand;
flat varying vec3 vRise;
flat varying vec2 vHem;
varying vec3 vWay;
varying float vKm;
varying float vThick;
varying float vPacked;

vec4 glowOf(float km, float energy, float tall) {
  float bent = km > BEND ? BEND + (km - BEND) / tall : km;
  float row = sqrt(clamp((bent - LOW) / (HIGH - LOW), 0., 1.));
  return textureLod(uTable, vec2((energy + .5) / COLUMNS, (row * (ROWS - 1.) + .5) / ROWS), 0.);
}
void main() {
  vec3 at = vec3(gl_FragCoord.xy, 1.);
  float first = -dot(vFirst, at), second = -dot(vSecond, at);
  float near = min(first, second), far = max(first, second);
  float wide = max(far - near, 1e-3);
  float share = clamp(-first / (second - first + (second >= first ? 1e-4 : -1e-4)), 0., 1.);
  float soft = .5 * vThick + .5;
  float covered = vThick * (smoothstep(-soft, soft, near + wide) - smoothstep(-soft, soft, near));
  if (covered <= 0.) discard;
  float away = length(vWay);
  vec3 way = vWay / away;
  float closest = dot(uGlobe.xyz, way);
  float inside = closest * closest - uGlobe.w;
  if (closest > 0. && inside > 0. && closest - sqrt(inside) < away) discard;
  float lean = max(length(cross(way, normalize(vRise))), .12);
  vec4 ray = textureLod(uRays, vec2(mix(vAlong.x, vAlong.y, share), vAlong.w), vAlong.z);
  float hem = 1. - smoothstep(HEM_FROM, HEM_TO, vKm - vHem.x);
  float light = mix(ray.a, ray.r, vStrand.y * (1. - HEM_CALM * hem)) * RAY_LIGHT;
  float edge = hem * hem * vStrand.y;
  float tall = mix(1., ray.b * RAY_TALL, vStrand.y);
  float energy = vStrand.x + (ray.g * 2. - 1.) * vStrand.z;
  float coarse = min(fwidth(vKm), 240.);
  vec4 glow = vec4(0.);
  if (coarse < COARSE) glow = glowOf(vKm, energy, tall);
  else for (float tap = -.5; tap < .6; tap += .2) glow += glowOf(vKm + tap * coarse, energy, tall) / 6.;
  float top = smoothstep(TOP_FROM, TOP_TO, vKm) * uLift;
  glow *= vec4(1. - TOP_DIM * top, mix(1., mix(1.7, .22, vStrand.y), uLift) * (1. + TOP_RED * top), 1. + TOP_VIOLET * top, vHem.y) * (1. + edge * vec4(HEM_BRIGHT, 0., HEM_VIOLET, HEM_PINK));
  gl_FragColor = vec4((uTints * glow).rgb * (vStrand.w * light * covered / wide * vPacked / lean), 1.);
}
`;

const SHIMMER = 0.12;
const COARSE_KM = 9;
const TOP = { from: 150, to: 300, dim: 0.35, red: 1.8, violet: 11 } as const;
const HEM = { from: 4, to: 17, calm: 0.62, bright: 0.35, pink: 0.6, violet: 1.6 } as const;
const decimal = (value: number) => value.toFixed(3);

export function strandDefines(strands: number, least: number): Record<string, string | number> {
  return {
    STRANDS: strands,
    LEAST: decimal(least),
    FOOT: decimal(FOOT_KM),
    BEND: decimal(BEND_KM),
    LOW: decimal(TABLE.lowestKm),
    HIGH: decimal(TABLE.highestKm),
    ROWS: decimal(TABLE.rows),
    COLUMNS: decimal(TABLE.columns),
    COARSE: decimal(COARSE_KM),
    SHIMMER: decimal(SHIMMER),
    TOP_FROM: decimal(TOP.from),
    TOP_TO: decimal(TOP.to),
    TOP_DIM: decimal(TOP.dim),
    TOP_RED: decimal(TOP.red),
    TOP_VIOLET: decimal(TOP.violet),
    HEM_FROM: decimal(HEM.from),
    HEM_TO: decimal(HEM.to),
    HEM_CALM: decimal(HEM.calm),
    HEM_BRIGHT: decimal(HEM.bright),
    HEM_VIOLET: decimal(HEM.violet),
    HEM_PINK: decimal(HEM.pink),
    RAY_LIGHT: decimal(RAY_RANGE.light),
    RAY_TALL: decimal(RAY_RANGE.tall),
  };
}
