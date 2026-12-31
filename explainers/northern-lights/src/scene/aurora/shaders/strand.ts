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
uniform float uShimmer;
uniform vec4 uStrands[STRANDS];
uniform vec4 uReach[STRANDS];
flat varying vec3 vFirst;
flat varying vec3 vSecond;
flat varying vec4 vAlong;
flat varying vec4 vStrand;
flat varying vec2 vHem;
varying vec3 vWay;
varying float vKm;
varying float vThick;
varying float vPacked;
varying float vLean;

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
  vec3 rise = second ? aNextRise.xyz : aRise.xyz;
  vWay = foot + rise * (vKm - FOOT) - uEye;
  vLean = 1. / max(length(cross(normalize(vWay), normalize(rise))), .12);
  float scale = uFocal / max(length(vWay), 1.);
  float reach = distance(aFoot.xyz, aNextFoot.xyz) * scale;
  float apart = abs(dot(vFirst, vec3(middle, 1.)));
  float turned = 1. - min(apart / max(reach, 1e-3), 1.);
  float thick = max((look.x + TURN_THICK * look.z * turned * turned) * scale, LEAST);
  vThick = thick;
  vPacked = reach / thick;
  vec2 grow = (second ? nextAside * side : -aside * side) * (thick * .5 + .7);
  vec2 along = second ? vec2(-nextAside.y, nextAside.x) : vec2(-aside.y, aside.x);
  grow += along * (upper ? .5 : -.5) * max(SHORTEST - tall, 0.);
  clip.xy += grow * 2. / uSize * clip.w;
  float u = fract(aFoot.w), next = fract(aNextFoot.w);
  vAlong = vec4(u, next, (next - u) * .5 / max(apart, 1.), (which + .5) / float(STRANDS));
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
flat varying vec2 vHem;
varying vec3 vWay;
varying float vKm;
varying float vThick;
varying float vPacked;
varying float vLean;

vec4 glowOf(float km, float energy, float tall) {
  float bent = km > BEND ? BEND + (km - BEND) / tall : km;
  float row = sqrt(clamp((bent - LOW) / (HIGH - LOW), 0., 1.));
  return textureLod(uTable, vec2((energy + .5) / COLUMNS, (row * (ROWS - 1.) + .5) / ROWS), 0.);
}
vec4 raysAt(float along) {
  return textureLod(uRays, vec2(along, vAlong.w), 0.);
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
  float along = mix(vAlong.x, vAlong.y, share);
  vec4 ray = .5 * (raysAt(along - vAlong.z) + raysAt(along + vAlong.z));
  float above = vKm - vHem.x;
  float hem = 1. - smoothstep(HEM_FROM, HEM_TO, above);
  float light = mix(ray.a, ray.r, vStrand.y * (1. - HEM_CALM * hem)) * RAY_LIGHT;
  float knot = smoothstep(KNOT_FROM, KNOT_TO, ray.r * RAY_LIGHT);
  float edge = hem * vStrand.y;
  float under = edge * (1. - smoothstep(0., UNDER, above));
  float tall = mix(1., ray.b * RAY_TALL, vStrand.y);
  float energy = vStrand.x + (ray.g * 2. - 1.) * vStrand.z;
  float coarse = min(fwidth(vKm), 240.);
  vec4 glow = vec4(0.);
  if (coarse < COARSE) glow = glowOf(vKm, energy, tall);
  else for (float tap = -.5; tap < .6; tap += .2) glow += glowOf(vKm + tap * coarse, energy, tall) / 6.;
  float top = smoothstep(TOP_FROM, TOP_TO, vKm) * uLift;
  glow *= vec4(1. - TOP_DIM * top, mix(1., mix(1.7, .42, vStrand.y), uLift) * (1. + TOP_RED * top), 1. + TOP_VIOLET * top, mix(1., vHem.y, .5 + .5 * knot)) * (1. - edge * HEM_DIM * (1. - knot));
  glow *= 1. + under * vec4(-UNDER_DIM, 0., 0., UNDER_PINK);
  gl_FragColor = vec4((uTints * glow).rgb * (vStrand.w * light * covered / wide * vPacked * vLean), 1.);
}
`;

const SHIMMER = 0.12;
const COARSE_KM = 9;
const TOP = { from: 150, to: 300, dim: 0.35, red: 1.8, violet: 11 } as const;
const HEM = { from: 2, to: 12, calm: 0.62, dim: 0.15 } as const;
const KNOT = { from: 0.5, to: 2 } as const;
const UNDER = { km: 5, dim: 0.15, pink: 0.5 } as const;
const TURN_THICK_KM = 5;

export function strandDefines(strands: number, least: number): Record<string, string | number> {
  const decimals = {
    LEAST: least,
    FOOT: FOOT_KM,
    BEND: BEND_KM,
    LOW: TABLE.lowestKm,
    HIGH: TABLE.highestKm,
    ROWS: TABLE.rows,
    COLUMNS: TABLE.columns,
    COARSE: COARSE_KM,
    SHIMMER,
    TOP_FROM: TOP.from,
    TOP_TO: TOP.to,
    TOP_DIM: TOP.dim,
    TOP_RED: TOP.red,
    TOP_VIOLET: TOP.violet,
    HEM_FROM: HEM.from,
    HEM_TO: HEM.to,
    HEM_CALM: HEM.calm,
    HEM_DIM: HEM.dim,
    KNOT_FROM: KNOT.from,
    KNOT_TO: KNOT.to,
    UNDER: UNDER.km,
    UNDER_DIM: UNDER.dim,
    UNDER_PINK: UNDER.pink,
    TURN_THICK: TURN_THICK_KM,
    RAY_LIGHT: RAY_RANGE.light,
    RAY_TALL: RAY_RANGE.tall,
  };
  const written = Object.entries(decimals).map(([name, value]) => [name, value.toFixed(3)]);
  return { STRANDS: strands, ...Object.fromEntries(written) };
}
