import { AXIS_GLSL } from './fieldShader';

export const STREAM_VERTEX = /* glsl */ `
${AXIS_GLSL}
uniform highp sampler2D uPaths;
uniform float uTime;
uniform vec4 uShown;
uniform float uGlass;
uniform float uBase;
uniform vec2 uPixel;
uniform float uLeast;
uniform float uNear;
uniform float uEnd;
uniform vec4 uTower;
uniform float uGathered;
attribute vec4 aSeed;
attribute vec3 aKind;
varying float vSide;
varying float vShown;
varying vec3 vTone;
varying float vBehind;
const vec3 WARM = vec3(.98, .36, .06);
const vec3 WARM_HIGH = vec3(1., .47, .15);
const vec3 COOL = vec3(.3, .78, 1.5);
const vec3 RING = vec3(1.25, .8, .3);
const vec3 SINKING = vec3(.92, .62, 1.3);
const vec2 AWAY = vec2(.5, .85);
const float TALL = 1.9;
const float SINK_TAIL = .3;
const float SINK_TURNS = 1.7;
const float TAIL = .065;
const float RING_TAIL = .085;
const float LOOSE_TAIL = .8;
const float SEEN_IN_FUNNEL = .35;
const float FEW_WARM = .5;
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
vec3 sinkAt(float along) {
  float y = mix(uFunnel.w * .92, 60. + 120. * aSeed.y, along);
  float r = radiusAt(y) * (.06 + .24 * sqrt(aSeed.x));
  float turn = aSeed.z * 6.2832 - along * SINK_TURNS;
  return vec3(axisAt(y) + r * vec2(cos(turn), sin(turn)), y).xzy;
}
vec3 placeAt(float along) { return aKind.x > 2.5 ? sinkAt(along) : aKind.x > 1.5 ? ringAt(along) : flowAt(along); }
void main() {
  bool sinks = aKind.x > 2.5;
  bool ring = aKind.x > 1.5 && !sinks;
  bool flows = aKind.x < 1.5;
  float tail = ring ? RING_TAIL : sinks ? SINK_TAIL : TAIL * aKind.z * mix(uNear, max(uNear, LOOSE_TAIL), uGathered);
  float pace = sinks ? .16 : ring ? uWhirl.z / (max(uWhirl.y, 60.) * 6.2832 * .8) : 1. / aKind.z * .022;
  float head = fract(aSeed.w + uTime * pace) * (1. + tail);
  float along = head - tail * (1. - position.x);
  float inside = clamp(along, 0., 1.);
  vec3 here = placeAt(inside);
  vec3 ahead = placeAt(flows ? min(inside + .006, 1.) : inside + .004);
  vec3 before = flows ? flowAt(max(inside - .006, 0.)) : here;
  vec4 clip = projectionMatrix * viewMatrix * vec4(here, 1.);
  vec4 next = projectionMatrix * viewMatrix * vec4(ahead, 1.);
  vec4 last = projectionMatrix * viewMatrix * vec4(before, 1.);
  vec2 way = (next.xy / max(next.w, .1) - last.xy / max(last.w, .1)) / uPixel;
  way = normalize(way + vec2(1e-5, 0.));
  float body = smoothstep(0., .55, position.x) * smoothstep(1., .9, position.x);
  float wide = clamp((flows ? mix(30., 13., uGathered) : 7.) * projectionMatrix[1][1] / max(clip.w, 1.) / uPixel.y, uLeast, uLeast * 2.) * mix(.35, 1., body);
  clip.xy += vec2(-way.y, way.x) * position.y * wide * uPixel * clip.w;
  gl_Position = clip.w < 1. ? vec4(0., 0., 2., 1.) : clip;
  vSide = position.y;
  vec2 off = here.xz - axisAt(here.y);
  float beyond = dot(off, normalize(here.xz - cameraPosition.xz)) / max(length(off), 1.);
  vBehind = flows ? -1. : sinks ? SEEN_IN_FUNNEL : smoothstep(-.25, .25, beyond);
  float span = ring ? smoothstep(4., 16., uWhirl.y * projectionMatrix[1][1] / max(clip.w, 1.) / uPixel.y) : 1.;
  float down = dot(here.xz - uTower.xy, uTower.zw);
  float ends = span * smoothstep(uEnd, uEnd * .6, down) * smoothstep(0., .05, along) * smoothstep(1., .9, along);
  if (flows && uNear < 1.) {
    float apart = distance(here, cameraPosition) / length(cameraPosition);
    float high = max(cameraPosition.y * .6, uBase * TALL);
    float open = smoothstep(AWAY.x, AWAY.y, apart) * smoothstep(high, high * .5, here.y);
    ends *= mix(open, 1., smoothstep(.45, 1., uNear));
  }
  if (flows && uGathered > 0.) {
    float away = length(here.xz);
    float few = step(fract(aSeed.w * 13.7), mix(1., FEW_WARM, smoothstep(500., 1300., away)));
    float rises = mix(1., smoothstep(420., 120., here.y), smoothstep(900., 500., away));
    ends *= mix(1., smoothstep(6000., 2400., away) * (aKind.x < .5 ? few : rises), uGathered);
  }
  vShown = body * ends * (.45 + .55 * fract(aSeed.w * 7.3)) * (sinks ? uShown.w : ring ? uShown.z : aKind.x > .5 ? uShown.y : uShown.x);
  vTone = sinks ? SINKING : ring ? RING : aKind.x > .5 ? COOL : mix(WARM, WARM_HIGH, smoothstep(5000., 11000., here.y));
}
`;

export const STREAM_FRAGMENT = /* glsl */ `
uniform sampler2D uOld;
uniform sampler2D uOldFar;
uniform vec2 uPixel;
uniform float uGlass;
varying float vSide;
varying float vShown;
varying vec3 vTone;
varying float vBehind;
const float SEEN_THROUGH = .8;
void main() {
  vec2 at = gl_FragCoord.xy * uPixel * .5;
  float away = 1. / gl_FragCoord.w;
  float cover = texture2D(uOld, at).a;
  float hidden = cover * vBehind;
  if (vBehind < 0.) {
    vec2 cell = 1. / vec2(textureSize(uOldFar, 0));
    hidden = 0.;
    for (int n = 0; n < 9; n++) {
      float far = texture2D(uOldFar, at + (vec2(n % 3, n / 3) - 1.) * 2. * cell).r * 1000.;
      hidden += far > 0. ? smoothstep(far * .97, far * 1.08 + 200., away) : 0.;
    }
    hidden *= cover / 9.;
  }
  hidden *= 1. - SEEN_THROUGH * uGlass;
  float soft = 1. - vSide * vSide;
  float share = vShown * soft * (1. - clamp(hidden, 0., 1.));
  if (share < .004) discard;
  gl_FragColor = vec4(vTone * share * mix(1., .95, uGlass), share * mix(.94, .62, uGlass));
}
`;
