import { GRAVITY, METRE } from '../constants';

const DIGITS = 6;

export function f(value: number): string {
  const text = String(Number(value.toPrecision(DIGITS)));
  return /[.e]/.test(text) ? text : `${text}.`;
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
uniform float uTime;
uniform float uNight;
uniform vec3 uSun;
uniform vec3 uSunTone;
uniform vec3 uSkyTone;
uniform vec3 uEarthTone;
uniform vec3 uHazeTone;
uniform float uHazeM;
uniform vec2 uWind;
uniform vec4 uFires[2];
`;

export const FIRELIGHT_GLSL = /* glsl */ `
const vec3 FIRE_NEAR = vec3(1., .33, .07);
const vec3 FIRE_FAR = vec3(1., .16, .025);
vec3 fireOn(vec3 at, vec3 n, float wrap) {
  vec3 light = vec3(0.);
  for (int fire = 0; fire < 2; fire++) {
    vec3 to = uFires[fire].xyz - at;
    float far = max(length(to), 1.);
    float facing = max((dot(n, to / far) + wrap) / (1. + wrap), 0.);
    float fall = uFires[fire].w / (1. + far * far / 60000.);
    light += mix(FIRE_FAR, FIRE_NEAR, clamp(fall, 0., 1.)) * fall * facing;
  }
  return light;
}
`;

export const HAZE_GLSL = /* glsl */ `
vec3 hazed(vec3 light, float farM) { return mix(uHazeTone, light, exp(-farM / uHazeM)); }
`;
