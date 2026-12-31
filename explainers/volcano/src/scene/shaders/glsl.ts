import { Color } from 'three';
import { LIFT_SOURCE, METRES_PER_UNIT, toMetres } from '../../model';
import { ROOM } from '../../theme';
import { GRAVITY, METRE, OUTER } from '../constants';

const DIGITS = 6;
const BACKDROP = { around: [5, -6], radius: 75, light: 0.6, sunward: 0.85, sinks: 3.2 } as const;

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
  return vec(...new Color(tone).convertLinearToSRGB().toArray());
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
  vec3 tone = mix(vec3(.045, .022, .02), vec3(.47, .07, .02), smoothstep(0., .32, heat));
  tone = mix(tone, vec3(.92, .32, .07), smoothstep(.24, .58, heat));
  tone = mix(tone, vec3(1., .53, .1), smoothstep(.54, .82, heat));
  tone = mix(tone, vec3(1., .74, .15), smoothstep(.8, 1.05, heat));
  return mix(tone, vec3(1., .88, .42), smoothstep(1.02, 1.35, heat));
}
`;

export const GRAIN_GLSL = /* glsl */ `
float grainAt(vec2 at) { return (fract(52.9829189 * fract(dot(at, vec2(.06711056, .00583715)))) - .5) / 255.; }
`;

export const SEEN_GLSL = /* glsl */ `
#include <tonemapping_pars_fragment>
${GRAIN_GLSL}
vec3 seen(vec3 light) {
  vec3 tone = sRGBTransferOETF(vec4(ACESFilmicToneMapping(light), 1.)).rgb;
  return tone + grainAt(gl_FragCoord.xy);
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
vec3 skyAt(vec3 d) {
  vec3 sky = openSky(d);
  float share = ${f(BACKDROP.light)} * exp(min(overHorizon(d), 0.) * ${f(BACKDROP.sinks)});
  return mix(sky, mix(roomAt(d), sky, share), uRoom);
}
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
