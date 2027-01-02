import { STORM_BOX } from '../constants';
import { SHOWER } from '../geometry/ringPaths';
import { vec } from './text';

export const LOBES = 64;

export const BOX_GLSL = /* glsl */ `
const vec3 BOX_FROM = ${vec(...STORM_BOX.from)};
const vec3 BOX_SIZE = ${vec(...STORM_BOX.size)};
`;

export const SHAPE_FRAGMENT = /* glsl */ `
${BOX_GLSL}
uniform float uSlice;
uniform vec4 uLobes[${LOBES}];
uniform vec4 uTower;
uniform vec4 uUp;
uniform vec4 uAnvil;
uniform vec4 uRain;
uniform vec4 uRainSize;
uniform vec4 uDeck;
uniform vec4 uDeckSize;
uniform vec4 uSlot;
uniform vec4 uForm;
uniform float uCurtain;
uniform float uGathered;
varying vec2 vAt;
float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.) / k;
  return min(a, b) - h * h * k * .25;
}
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
const float DISC = 9500.;
const vec4 CURTAIN = vec4(7200., -3000., 3600., 6600.);
const vec4 SHOWER = ${vec(...SHOWER.at, ...SHOWER.halfM)};
void main() {
  vec3 p = BOX_FROM + BOX_SIZE * vec3(vAt, uSlice);
  float base = uUp.x;
  float top = uUp.y;
  float lean = uUp.z;
  float up = clamp((p.y - base) / (top - base), 0., 1.2);
  vec2 wind = uTower.zw;
  vec2 axis = uTower.xy + wind * lean * (p.y - base);
  float wide = uUp.w * (1. - .16 * sin(min(up, 1.) * 3.1416) + .3 * smoothstep(.72, 1., up));
  float tower = (length(p.xz - axis) - wide) * .95;
  tower = smax(tower, p.y - top, 900.);
  float lobes = 1e5;
  for (int i = 0; i < ${LOBES}; i++) {
    vec4 lobe = uLobes[i];
    if (lobe.w <= 0.) continue;
    lobes = smin(lobes, length(p - lobe.xyz) - lobe.w, 160.);
  }
  float body = smin(tower, lobes, 260.);
  vec2 deckAt = (p.xz - uDeck.xy) / uDeckSize.xz;
  float out_ = length(deckAt);
  float brim = (out_ - 1.) * min(uDeckSize.x, uDeckSize.z);
  float roof_ = base + uDeckSize.y * mix(1., .3, smoothstep(.1, 1., out_));
  float deck = smax(brim, (p.y - roof_) * .85, 900.);
  float soft = smoothstep(500., -500., deck - body) * .55;
  body = smin(body, deck, 1400.);
  vec2 from = p.xz - (uTower.xy + wind * lean * (uAnvil.x - base));
  float down = dot(from, wind);
  float side = dot(from, vec2(-wind.y, wind.x));
  float reach = uAnvil.y;
  float half_ = uAnvil.z * sqrt(clamp(1. + down / 7400., 0., 1.)) + max(down, 0.) * .36;
  float tip = down - reach + side * side / (reach * 1.3);
  float plume = max(tip, max(abs(side) - half_, -down - 6400.));
  float plan = mix(length(from) - DISC, plume, uForm.x);
  float thin = uAnvil.w * mix(1., .34, smoothstep(0., mix(DISC, reach * .8, uForm.x), mix(length(from), down, uForm.x)));
  float roof = uAnvil.x - .012 * max(down, 0.) + 260. * exp(-dot(from, from) / 1.6e7);
  float mid = roof - thin * .5;
  vec2 q = vec2(plan, abs(p.y - mid) - thin * .5) + 420.;
  float anvil = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - 420.;
  float ice = max(soft, smoothstep(3500., mix(9000., 15000., uForm.x), mix(length(from), down, uForm.x)) * smoothstep(900., -300., anvil) * step(anvil, body + 700.));
  body = smin(body, anvil, 2200.);
  vec2 slot = p.xz - uSlot.xy;
  vec2 along = normalize(vec2(.82, .57));
  float run = clamp(dot(slot, along), -1900., 900.);
  float cut = length(slot - along * run) - uSlot.z * uForm.w * (1. + .35 * smoothstep(0., 3500., p.y - base)) + 900. * (1. - uForm.w);
  cut = max(cut, p.y - base - uSlot.w);
  body = smax(body, -cut, 500.);
  body = smax(body, base - p.y, 180.);
  vec2 wet = (p.xz - uRain.xy - wind * lean * .6 * p.y) / uRainSize.xy;
  float rain = smoothstep(1.05, .35, length(wet)) * smoothstep(uRain.z, uRain.z * .5, p.y) * uRain.w;
  vec2 hook = p.xz - uRainSize.zw;
  float curl = abs(length(hook) - 2100.) / 620.;
  float far = smoothstep(.55, -.9, dot(normalize(hook + .01), normalize(vec2(.35, 1.))));
  rain += uForm.z * .6 * smoothstep(1., .1, curl) * far * smoothstep(base * 2., base, p.y);
  vec2 hung = abs(p.xz - CURTAIN.xy) / CURTAIN.zw;
  rain += uCurtain * uForm.x * 1.5 * smoothstep(1., .55, hung.x) * smoothstep(1., .45, hung.y) * smoothstep(4200., 1800., p.y);
  vec2 showered = abs(p.xz - SHOWER.xy) / (SHOWER.zw * 1.25);
  rain = mix(rain, 1.7 * smoothstep(1., .5, showered.x) * smoothstep(1., .4, showered.y) * smoothstep(3000., 1900., p.y), uGathered);
  gl_FragColor = vec4(body * .001, ice, rain, 1.);
}
`;

export const LIT_FRAGMENT = /* glsl */ `
${BOX_GLSL}
uniform highp sampler3D uStorm;
uniform float uSlice;
uniform vec3 uSun;
uniform vec4 uUp;
uniform vec4 uWall;
uniform vec4 uAxis;
uniform float uThin;
varying vec2 vAt;
float lossAt(vec3 p) {
  vec3 at = (p - BOX_FROM) / BOX_SIZE;
  if (at.y > 1. || any(lessThan(at.xz, vec2(0.))) || any(greaterThan(at.xz, vec2(1.)))) return 0.;
  vec4 storm = textureLod(uStorm, at, 0.);
  float body = clamp(-storm.r * 2.6 + .2, 0., 1.) * mix(.006, .0015, storm.g);
  float hung = smoothstep(1., .7, length(p.xz - uAxis.zw) / uWall.x) * smoothstep(uUp.x - uWall.y * .9, uUp.x - uWall.y * .4, p.y) * step(p.y, uUp.x + 300.) * step(1., uWall.y);
  return (max(body, hung * .006) + storm.b * .0005) * uThin;
}
float depthAlong(vec3 p, vec3 way, float reach, int count) {
  float sum = 0.;
  float before = 0.;
  for (int i = 1; i <= count; i++) {
    float share = float(i) / float(count);
    float far = reach * share * share;
    sum += lossAt(p + way * mix(before, far, .5)) * (far - before);
    before = far;
  }
  return sum;
}
void main() {
  vec3 p = BOX_FROM + BOX_SIZE * vec3(vAt, uSlice);
  float sun = depthAlong(p, uSun, 15000., 26);
  float sky = exp(-.35 * depthAlong(p, vec3(0., 1., 0.), 13000., 10)) * .34;
  float low = 0.;
  for (int i = 0; i < 6; i++) {
    float turn = float(i) * 1.0472 + .3;
    vec3 out_ = vec3(cos(turn), 0., sin(turn));
    sky += exp(-.35 * depthAlong(p, normalize(out_ + vec3(0., .85, 0.)), 14000., 9)) * .11;
    low += exp(-.5 * depthAlong(p, normalize(out_ + vec3(0., min(.12 - p.y * .00004, .1), 0.)), 16000., 10)) / 6.;
  }
  float down = exp(-.5 * depthAlong(p, vec3(0., -1., 0.), max(p.y, 1.), 6));
  gl_FragColor = vec4(min(sun, 12.), sky, low, down);
}
`;
