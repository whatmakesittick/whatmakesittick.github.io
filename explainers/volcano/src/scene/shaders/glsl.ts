import { Color } from 'three';
import { toRadians } from '@core/math';
import { LIFT_SOURCE, METRES_PER_UNIT, RIM, VENTS, toMetres } from '../../model';
import { ROOM } from '../../theme';
import { GRAVITY, METRE, OUTER, SLOPE } from '../constants';
import { undeveloped } from './filmShader';

const DIGITS = 6;
const SUN_IN_PICTURE = { day: 0.638, dusk: 0.604 } as const;
const SUN_SETS = { day: 85, dusk: 258 } as const;
export const SKY_TURN = {
  day: turnOf(SUN_SETS.day, SUN_IN_PICTURE.day),
  dusk: turnOf(SUN_SETS.dusk, SUN_IN_PICTURE.dusk),
} as const;
const BACKDROP = { around: [5, -6], radius: 75, light: 0.6, sunward: 0.85, sinks: 3.2 } as const;

function turnOf(azimuthDeg: number, share: number): number {
  return toRadians(azimuthDeg - 360 * share);
}

export function f(value: number): string {
  const text = String(Number(value.toPrecision(DIGITS)));
  return /[.e]/.test(text) ? text : `${text}.`;
}

export function vec(...values: readonly number[]): string {
  return `vec${values.length}(${values.map(f).join(', ')})`;
}

export function rgb(tone: string): string {
  return vec(...new Color(tone).toArray());
}

export function shown(tone: string): string {
  return vec(...undeveloped(tone).toArray());
}

export const SCALE_GLSL = /* glsl */ `
const float METRE = ${f(METRE)};
const float GRAVITY = ${f(GRAVITY)};
`;

export const DICE_GLSL = /* glsl */ `
vec4 dice(vec2 at) {
  vec4 p = fract(at.xyxy * vec4(.1031, .103, .0973, .1099));
  p += dot(p, p.wzxy + 33.33);
  return fract((p.xxyz + p.yzzw) * p.zywx);
}
`;

export const FIRE_GLSL = /* glsl */ `
vec3 fireTone(float heat) {
  float over = heat - 1.;
  return mix(1.25, 4.2, uNight) * exp(5.2 * over) * vec3(1., .2 * exp(.8 * over), .018 * exp(2. * over));
}
`;

export const AIR_GLSL = /* glsl */ `
uniform highp sampler3D uNoise;
uniform float uTime;
uniform float uNight;
uniform vec3 uSun;
uniform vec3 uSunTone;
uniform vec3 uHighSunTone;
uniform float uShadowM;
uniform vec3 uSkyTone;
uniform vec3 uEarthTone;
uniform float uHazeM;
uniform vec2 uWind;
uniform vec2 uWay;
uniform vec4 uFires[2];
uniform float uCut;
uniform float uPlain;
uniform float uRoom;
vec4 noiseBy(vec3 at, float step_) { return textureLod(uNoise, at, clamp(floor(log2(step_ * 64.) + .5), 0., 6.)); }
`;

export const SKY_GLSL = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uLow;
uniform vec3 uBand;
uniform vec3 uMiddle;
uniform float uGlow;
uniform sampler2D uDaySky;
uniform sampler2D uDuskSky;
uniform vec2 uSkies;
uniform float uHung;
vec3 roomAt(vec3 d) {
  float wall = exp(-pow(d.y * 1.9 + .22, 2.) * 3.);
  return mix(${shown(ROOM.dark)}, ${shown(ROOM.glow)}, wall);
}
float overHorizon(vec3 d) {
  float near = 1. / (distance(cameraPosition.xz, ${vec(...BACKDROP.around)}) + ${f(BACKDROP.radius)});
  return d.y + max(cameraPosition.y, 0.) * mix(${f(1 / OUTER)}, near, uRoom);
}
vec3 openSky(vec3 d) {
  float up = max(overHorizon(d), 0.);
  vec2 way = d.xz / max(length(d.xz), 1e-4);
  float side = mix(.5 + .5 * dot(way, uSun.xz / max(length(uSun.xz), 1e-4)), ${f(BACKDROP.sunward)}, uRoom);
  vec3 tone = mix(uLow, uTop, 1. - exp(-up * 3.4));
  float near = side * side;
  float wisps = texture(uNoise, vec3(way * 1.1, up * 3.1)).g - .5;
  tone = mix(tone, uMiddle, uGlow * exp(-pow((up - .13) * 6.5, 2.)) * (.2 + .7 * near) * (1. + wisps * .7));
  return mix(tone, uBand, uGlow * exp(-up * (17. + 16. * wisps)) * (.08 + .9 * near * near));
}
const float QUARTER = 1.5707963;
vec2 skySpot(vec3 d, float turn) {
  float up = asin(clamp(overHorizon(d), 0., 1.)) / QUARTER;
  return vec2((atan(d.x, -d.z) - turn) / (4. * QUARTER), 1. - up * (1.5 - .5 * up));
}
vec3 skyLight(vec3 code) {
  return pow(code, vec3(2.6)) * 8.;
}
vec3 pictured(vec3 d, float level) {
  vec3 tone = vec3(0.);
  if (uSkies.x > 0.) tone += uSkies.x * skyLight(textureLod(uDaySky, skySpot(d, ${f(SKY_TURN.day)}), level).rgb);
  if (uSkies.y > 0.) tone += uSkies.y * skyLight(textureLod(uDuskSky, skySpot(d, ${f(SKY_TURN.dusk)}), level).rgb);
  return tone;
}
vec3 inTheRoom(vec3 sky, vec3 d) {
  float share = ${f(BACKDROP.light)} * exp(min(overHorizon(d), 0.) * ${f(BACKDROP.sinks)});
  return mix(sky, mix(roomAt(d), sky, share), uRoom);
}
vec3 farAir(vec3 d) {
  vec3 tone = pictured(vec3(d.x, max(d.y, 0.) + .05, d.z), 5.);
  return mix(vec3(dot(tone, vec3(.3, .55, .15))) * vec3(.98, 1., 1.05), tone, .55 - .1 * uNight);
}
vec3 skyAt(vec3 d) { return inTheRoom(uHung > 0. ? mix(openSky(d), farAir(d), uHung) : openSky(d), d); }
vec3 hazed(vec3 tone, vec3 d, float farM) { return mix(skyAt(d), tone, exp(-farM / uHazeM)); }
`;

const [SOURCE_X, SOURCE_Y, SOURCE_Z] = LIFT_SOURCE;

export const LAND_GLSL = /* glsl */ `
uniform sampler2D uRelief;
uniform vec4 uBox;
uniform float uLift;
vec2 onMap(vec2 p) { return (p - uBox.xy) * uBox.zw; }
vec2 mirrored(vec2 p) {
  vec2 low = uBox.xy;
  vec2 high = uBox.xy + 1. / uBox.zw;
  return clamp(high - abs(high - (low + abs(p - low))), low, high);
}
vec2 inBox(vec2 p) { return clamp(p, uBox.xy, uBox.xy + 1. / uBox.zw); }
float liftAt(vec2 p) {
  vec2 away = (p - ${vec(SOURCE_X, SOURCE_Z)}) / ${f(-SOURCE_Y)};
  float spread = 1. + dot(away, away);
  return uLift / (spread * sqrt(spread));
}
float landAt(vec2 p) { return texture(uRelief, onMap(p)).r + liftAt(p); }
`;

export const COLLAR = { west: -2.1, north: -3.6, east: 2.6, south: 2.1 } as const;
export const COLLAR_LAP = 0.3;

export const RIM_GLSL = /* glsl */ `
float rimOf(vec2 away, float seed, float spout) {
  float r = length(away);
  if (r > ${f(RIM.reach)}) return 0.;
  float turn = atan(away.y, away.x);
  float ragged = sin(turn * 2. + seed) * .5 + sin(turn * 5. + seed * 2.3) * .3 + sin(turn * 11. + seed * 4.1) * .2;
  float at = r * (1. + .07 * ragged);
  float off = (1. - cos(turn - spout)) * 9.;
  float high = ${f(RIM.high)} * (1. + .4 * ragged) * (1. - .85 * exp(-off));
  float flank = high * pow(max(1. - max(at - ${f(RIM.crest)}, 0.) / ${f(RIM.reach * 0.92 - RIM.crest)}, 0.), 1.5);
  return at < ${f(RIM.crest)} ? mix(${f(-RIM.bowl)}, high, smoothstep(${f(RIM.floor)}, ${f(RIM.crest)}, at)) : flank;
}
float rimAt(vec2 p) {
  float rim = rimOf(p - ${vec(VENTS.south[0], VENTS.south[2])}, 1., ${f(RIM.spouts.south)}) + rimOf(p - ${vec(VENTS.north[0], VENTS.north[2])}, 4., ${f(RIM.spouts.north)});
  float lumps = textureLod(uNoise, vec3(p * .9, .2), 0.).g + .5 * textureLod(uNoise, vec3(p * 2.7, .6), 0.).g - .75;
  return rim + lumps * .2 * smoothstep(0., .06, abs(rim));
}
bool inCollar(vec2 p, float lap) {
  vec2 low = p - ${vec(COLLAR.west, COLLAR.north)} - lap;
  vec2 high = ${vec(COLLAR.east, COLLAR.south)} - lap - p;
  return min(min(low.x, low.y), min(high.x, high.y)) > 0.;
}
float soilAt(vec2 p) { return landAt(p) + rimAt(p); }
`;

export const FIRELIGHT_GLSL = /* glsl */ `
const vec3 FIRE_NEAR = vec3(1., .33, .07);
const vec3 FIRE_FAR = vec3(1., .16, .025);
vec3 fireReach(vec3 at, vec3 n, float wrap, float reach) {
  vec3 light = vec3(0.);
  for (int fire = 0; fire < 2; fire++) {
    vec3 to = uFires[fire].xyz - at;
    float far = max(length(to), 1.);
    float facing = max((dot(n, to / far) + wrap) / (1. + wrap), 0.);
    float fall = uFires[fire].w / (1. + far * far / reach);
    light += mix(FIRE_FAR, FIRE_NEAR, clamp(fall, 0., 1.)) * fall * facing;
  }
  return light;
}
vec3 fireOn(vec3 at, vec3 n, float wrap) { return fireReach(at, n, wrap, 60000.); }
`;

export const UNIT_M = f(METRES_PER_UNIT);

export function metres(units: number): string {
  return f(toMetres(units));
}

export const PHOTO_GLSL = /* glsl */ `
uniform sampler2D uLayers;
uniform sampler2D uBlocks;
uniform sampler2D uCrust;
uniform sampler2D uMelt;
vec2 turned(vec2 at, float turn) { return vec2(at.x * cos(turn) - at.y * sin(turn), at.x * sin(turn) + at.y * cos(turn)); }
vec2 slopeOf(vec4 print) { return (print.ba - ${f(SLOPE.level)}) * ${f(1 / SLOPE.gain)}; }
`;
