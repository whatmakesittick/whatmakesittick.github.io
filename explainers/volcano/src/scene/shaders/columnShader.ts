import { AIR_GLSL, FIRELIGHT_GLSL, SCALE_GLSL, SKY_GLSL, f } from './glsl';
import { CAP_DRIFT } from '../parts/cloudShape';

const FAR_M = 400000;

export const FAR_GLSL = /* glsl */ `
vec4 farOf(float metres, float weight) {
  float far = min(sqrt(metres / ${f(FAR_M)}), .999);
  return vec4(floor(far * 255.) / 255., fract(far * 255.), weight, 1.);
}
float metresOf(vec2 texel) {
  float far = texel.r + texel.g / 255.;
  return far * far * ${f(FAR_M)};
}
`;

export const STEM_GLSL = /* glsl */ `
uniform vec3 uStem;
uniform vec4 uBody;
uniform float uPace;
uniform float uGrain;
`;

export const COLUMN_GLSL = /* glsl */ `
uniform vec4 uCap;
uniform float uSeed;
const vec2 SURGE = vec2(-.6, 0.);
const float EVEN = .4;
const float SMALLER = 4.6;
const float ROUGH = 1.7;
const float FINE = .3;

vec2 stemAt(float up) {
  float share = clamp(up / uBody.y, 0., 1.4);
  vec2 sway = vec2(sin(up * .00041 + .7), cos(up * .00053 + 2.1)) * min(up, 9000.) * .03;
  return uStem.xz + uWay * uBody.w * uBody.y * share * sqrt(share) + sway;
}

float bodyAt(vec3 p, out float unit, out vec3 spot) {
  float up = p.y - uStem.y;
  float high = clamp(up, 0., uBody.y);
  float wide = uBody.x + uBody.z * high;
  float even = min(high, uBody.y * EVEN);
  unit = uBody.x + uBody.z * even;
  vec2 off = p.xz - stemAt(high);
  float over = max(up - uBody.y + wide * 1.1, 0.) * .9;
  float coat = (wide - length(vec3(off, over))) / unit;
  if (up < uBody.x * 3.5) {
    vec2 low = off - SURGE * uBody.x;
    float surge = (1. - length(vec3(low / 1.8, high - uBody.x * .5)) / uBody.x) * 1.1;
    float near = max(.4 - abs(coat - surge), 0.);
    coat = max(coat, surge) + near * near * .6;
  }
  spot = vec3(off.x / unit, log(unit / uBody.x) / uBody.z + (up - even) / unit - uTime * uPace, off.y / unit) * uGrain + uSeed;
  if (uCap.z > uBody.x) {
    vec2 aim = p.xz - stemAt(uCap.x) - uWay * uCap.z * ${f(CAP_DRIFT)};
    float reach = max(length(aim), 1.);
    vec2 way = aim / reach;
    float lobes = 1. + .13 * way.x * (4. * way.x * way.x - 3.) + .16 * dot(way, uWay) + .09 * way.y * way.x;
    float a = reach / (uCap.z * lobes);
    float v = p.y - uCap.x - uCap.y * .15 * a * a;
    float tall = uCap.y * (v > 0. ? mix(1.05, .7, smoothstep(.1, 1., a)) : mix(2.3, .7, smoothstep(.12, .85, a)));
    float round_ = a * a;
    float cap = (1. - sqrt(round_ * mix(1., round_ * round_, uCap.w) + v * v / (tall * tall))) * tall / unit;
    float near = max(.5 - abs(coat - cap), 0.);
    coat = max(coat, cap) + near * near * .5;
    float thin = 1. - .3 * smoothstep(.35, .95, a);
    unit *= thin;
    coat /= thin;
  }
  coat -= .5 * smoothstep(.3, .75, -coat);
  return coat;
}

float domed(float cone) { return cone * (2. - cone); }
float headsAt(vec4 noise, float split) { return mix(domed(noise.r), domed(noise.b), split); }
float lumpAt(vec3 spot, out vec4 big) {
  big = textureLod(uNoise, spot, 0.);
  return (headsAt(big, .1) - .66) * ROUGH + (big.g - .5) * .8;
}
vec3 knobSpot(vec3 spot, vec4 big) { return spot.zxy * SMALLER + big.gar * .2; }
float knobAt(vec3 spot, vec4 big, float texel) {
  return (headsAt(noiseBy(knobSpot(spot, big), texel * uGrain * SMALLER), .08) - .65) * FINE;
}
`;

export const COLUMN_FRAGMENT = /* glsl */ `
layout(location = 0) out vec4 outLight;
layout(location = 1) out vec4 outFar;
${SCALE_GLSL}
${AIR_GLSL}
${FIRELIGHT_GLSL}
${SKY_GLSL}
${STEM_GLSL}
${COLUMN_GLSL}
${FAR_GLSL}
uniform vec3 uEye;
uniform mat4 uRays;
uniform vec3 uFrom;
uniform vec3 uUpTo;
uniform vec3 uGasTone;
uniform vec3 uFootTone;
uniform vec3 uKey;
uniform int uSteps;
varying vec2 vAt;
const vec3 MOON = vec3(.07, .09, .15);
const float CLEARER = .4;
const float ROOM_ = ROUGH * .36 + FINE * .3 + .2;

float solidAt(vec3 p, float fine, out vec3 look) {
  float wide;
  vec3 spot;
  vec4 big;
  float coat = bodyAt(p, wide, spot);
  float lump = lumpAt(spot, big);
  float knob = knobAt(spot, big, fine / wide);
  look = vec3(wide, lump, knob);
  return coat + lump + knob;
}
float roughAt(vec3 p) {
  float wide;
  vec3 spot;
  vec4 big;
  float coat = bodyAt(p, wide, spot);
  return coat + lumpAt(spot, big);
}

void main() {
  vec4 end = uRays * vec4(vAt, 1., 1.);
  vec3 d = normalize(end.xyz / end.w);
  vec3 a = (uFrom - uEye) / d;
  vec3 b = (uUpTo - uEye) / d;
  vec3 near = min(a, b);
  vec3 past = max(a, b);
  float at = max(max(max(near.x, near.y), near.z), 0.);
  float last = min(min(past.x, past.y), past.z);
  outLight = vec4(0.);
  outFar = vec4(1., 1., 0., 1.);
  if (last <= at) return;
  float texel = max(length(dFdx(d)), length(dFdy(d)));
  float before = at;
  float best = -1e6;
  float bestAt = at;
  bool hit = false;
  for (int i = 0; i < uSteps && at < last; i++) {
    vec3 p = uEye + d * at;
    float wide;
    vec3 spot;
    vec4 big;
    float coat = bodyAt(p, wide, spot);
    if (coat < -ROOM_) {
      before = at;
      at += max((-ROOM_ - coat) * .9 + .12, .12) * wide;
      continue;
    }
    float body = coat + lumpAt(spot, big);
    if (body > -.5 * FINE - .1) body += knobAt(spot, big, at * texel / wide);
    if (body > 0.) {
      hit = true;
      break;
    }
    float miss = body * wide / (at * texel);
    if (miss > best) {
      best = miss;
      bestAt = at;
    }
    before = at;
    at += max(-body * .34, .03) * wide;
  }
  vec3 look;
  if (hit) {
    for (int i = 0; i < 4; i++) {
      float half_ = (before + at) * .5;
      if (solidAt(uEye + d * half_, half_ * texel, look) > 0.) at = half_;
      else before = half_;
    }
  } else at = bestAt;
  float cover = hit ? 1. : clamp(1. + best * .7, 0., 1.);
  outFar = farOf(at, max(cover, .004));
  if (cover < .003) return;
  vec3 p = uEye + d * at;
  float fine = at * texel;
  float here = solidAt(p, fine, look);
  float wide = look.x;
  float e = max(wide * .045, at * texel * 1.2);
  vec3 other;
  vec3 slope = vec3(solidAt(p + vec3(e, 0., 0.), fine, other), solidAt(p + vec3(0., e, 0.), fine, other), solidAt(p + vec3(0., 0., e), fine, other)) - here;
  vec3 n = -normalize(slope + 1e-5);
  float dimmed = smoothstep(-.25, .3, roughAt(p + uKey * wide * .32)) * 1.1 + smoothstep(-.3, .3, roughAt(p + uKey * wide * .95)) * 1.3;
  float crease = smoothstep(-.6, .35, look.y) * .6 + smoothstep(-.24, .1, look.z) * .4;
  float high = smoothstep(uShadowM - 3200., uShadowM + 3800., p.y);
  float up = (p.y - uStem.y) / uCap.x;
  vec3 tone = mix(uFootTone, uGasTone, smoothstep(.02, .42, up)) * (.55 + .65 * crease);
  float key = max(dot(n, uKey) + .12, 0.) / 1.12 * exp(-dimmed);
  vec3 warm = mix(uHighSunTone, vec3(dot(uHighSunTone, vec3(.33))), .12);
  vec3 lit = mix(uSunTone, warm, high) * key * mix(.8, 1.1, uNight);
  lit += mix(uEarthTone, uSkyTone, .5 + .5 * n.y) * (.3 + .7 * crease) * mix(.8, 1.25, uNight);
  lit += MOON * uNight * (key * 2. + crease * .25);
  lit += fireOn(p, n, .35) * 2.;
  outLight = vec4(hazed(tone * lit, d, at * CLEARER) * cover, cover);
}
`;
