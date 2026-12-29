import { EARTH_RADIUS_KM } from '../../model/scale';
import { f, vec3 } from './glsl';

export const AIR = {
  topKm: 90,
  rayleighKm: 8,
  mieKm: 1.25,
  rayleigh: [0.0058, 0.0135, 0.0331],
  mie: 0.0042,
  mieLoss: 1.12,
  ozone: [0.00065, 0.00188, 0.000085],
  ozoneKm: 25,
  ozoneThick: 17,
  forward: 0.78,
  soft: 0.42,
  softLoss: 0.28,
} as const;

export const AIR_GLSL = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uUp;
uniform float uHeightKm;
uniform float uSunLight;
const float R_KM = ${f(EARTH_RADIUS_KM)};
const float TOP_KM = ${f(AIR.topKm)};
const float HR = ${f(AIR.rayleighKm)};
const float HM = ${f(AIR.mieKm)};
const vec3 BETA_R = ${vec3(AIR.rayleigh)};
const float BETA_M = ${f(AIR.mie)};
const float MIE_LOSS = ${f(AIR.mieLoss)};
const vec3 BETA_O = ${vec3(AIR.ozone)};
const float PI_ = 3.14159265;

float slantOf(float x, float height, float mu) {
  float c = sqrt(1.5707963 * (x + height));
  if (mu >= 0.) return c / ((c - 1.) * mu + 1.) * exp(-height);
  float across = sqrt(max(0., 1. - mu * mu)) * (x + height);
  float c0 = sqrt(1.5707963 * across);
  return 2. * c0 * exp(min(x - across, 40.)) - c / (1. - (c - 1.) * mu) * exp(-height);
}

vec3 depthToSun(float h, float mu) {
  float rayleigh = HR * slantOf(R_KM / HR, h / HR, mu);
  float mie = HM * slantOf(R_KM / HM, h / HM, mu);
  float graze = (R_KM + h) * sqrt(max(0., 1. - mu * mu)) / (R_KM + ${f(AIR.ozoneKm)});
  float below = 1. - smoothstep(10., 40., h);
  float ozone = ${f(AIR.ozoneThick)} / sqrt(max(1. - graze * graze, .012)) * (mu < 0. ? 2. - below : below) * step(graze, 1.02);
  return BETA_R * rayleigh + BETA_O * ozone + vec3(BETA_M * MIE_LOSS * mie);
}

vec3 throughAir(float h, float mu) { return exp(-min(depthToSun(h, mu), vec3(60.))); }

vec2 shellHits(float h, float mu, float across, float level) {
  float r = R_KM + h;
  float b = r * mu;
  float c = (h - level) * (2. * R_KM + h + level);
  float p = r * across;
  float gap = h > 2000. ? (R_KM + level - p) * (R_KM + level + p) : b * b - c;
  if (gap < 0.) return vec2(1., -1.);
  float q = sqrt(gap);
  if (b < 0.) return vec2(c / (q - b), q - b);
  return vec2(-(b + q), -c / (b + q));
}

float heightAt(float h, float mu, float t) {
  float r = R_KM + h;
  float rise = 2. * r * mu * t + t * t;
  return h + rise / (sqrt(max(0., r * r + rise)) + r);
}

float phaseR(float c) { return .0596831 * (1. + c * c); }
float phaseM(float c) {
  const float g = ${f(AIR.forward)};
  float wide = .1193662 * (1. - g * g) * (1. + c * c) / ((2. + g * g) * pow(1. + g * g - 2. * g * c, 1.5));
  return min(wide, 6.);
}

struct AirLight { vec3 glow; vec3 through; };

AirLight airAlong(float h, float mu, float sunUp, float sunAhead, float from, float to) {
  AirLight air = AirLight(vec3(0.), vec3(1.));
  if (to <= from) return air;
  float lowest = clamp(-(R_KM + h) * mu, from, to);
  float before = -sqrt(lowest - from);
  float after = sqrt(to - lowest);
  float stride = (after - before) / float(AIR_STEPS);
  float pr = phaseR(sunAhead);
  float pm = phaseM(sunAhead);
  vec3 depth = vec3(0.);
  float r = R_KM + h;
  for (int i = 0; i < AIR_STEPS; i++) {
    float x = before + (float(i) + .5) * stride;
    float t = lowest + sign(x) * x * x;
    float dt = 2. * abs(x) * stride;
    float high = max(heightAt(h, mu, t), 0.);
    float rho = exp(-high / HR) * dt;
    float haze = exp(-high / HM) * dt;
    float layer = max(0., 1. - abs(high - ${f(AIR.ozoneKm)}) / ${f(AIR.ozoneThick)}) * dt;
    vec3 loss = BETA_R * rho + BETA_O * layer + vec3(BETA_M * MIE_LOSS * haze);
    vec3 seen = exp(-(depth + loss * .5));
    depth += loss;
    float mus = clamp((r * sunUp + t * sunAhead) / (R_KM + high), -1., 1.);
    vec3 toSun = min(depthToSun(high, mus), vec3(60.));
    vec3 direct = exp(-toSun);
    vec3 spread = exp(-toSun * ${f(AIR.softLoss)}) * ${f(AIR.soft)} * .0795775;
    air.glow += seen * (BETA_R * rho * (direct * pr + spread) + BETA_M * haze * (direct * pm + spread));
  }
  air.glow *= uSunLight;
  air.through = exp(-depth);
  return air;
}

vec3 skyFill(float sunUp) {
  return vec3(.10, .17, .30) * smoothstep(-.12, .35, sunUp) + vec3(.05, .035, .05) * smoothstep(-.16, 0., sunUp) * (1. - smoothstep(0., .3, sunUp));
}
`;
