import { CURVE_PER_M } from '../constants';
import { f, vec3 } from './glsl';

export const AIR = {
  rayleigh: [0.0058, 0.0135, 0.0331],
  rayleighKm: 8,
  haze: 0.01,
  hazeKm: 1.6,
  topKm: 55,
} as const;

export const TONE_GLSL = /* glsl */ `
uniform float uGain;
uniform float uSteel;
uniform float uGlasses;
vec3 seen(vec3 light) {
  vec3 bright = max(light, vec3(0.)) * uGain;
  float grey = dot(bright, vec3(.25, .62, .13));
  bright = mix(bright, grey * vec3(.86, 1., 1.24), uSteel);
  vec3 tone = 1. - exp(-bright);
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;
  return max(tone * (1. - uGlasses) + grain * (.0004 + .012 * sqrt(tone)) * .35 * (1. - uGlasses), 0.);
}
`;

export const FORWARD_GLSL = /* glsl */ `
const float PI = 3.14159265;
float forward(float c, float g) { return (1. - g * g) / (4. * PI * pow(1. + g * g - 2. * g * c, 1.5)); }
`;

export const AIR_GLSL = /* glsl */ `
uniform sampler2D uSky;
uniform vec4 uSkyRows;
uniform vec3 uSun;
uniform vec3 uSunTone;
uniform float uLeft;
${FORWARD_GLSL}
const vec3 LOSS = ${vec3(AIR.rayleigh.map((loss) => loss + AIR.haze))};
float turnOf(vec2 east_south) { return atan(east_south.x, -east_south.y) / (2. * PI) + .5 / uSkyRows.x; }
vec4 skyMap(vec3 way) {
  float rise = sqrt(asin(clamp(way.y, 0., 1.)) * 2. / PI);
  return texture2D(uSky, vec2(turnOf(way.xz), (uSkyRows.z + .5 + rise * (uSkyRows.y - 1.)) / uSkyRows.w));
}
vec3 airBefore(vec2 way, float km) {
  float row = sqrt(clamp(km / 120., 0., 1.)) * (uSkyRows.z - 1.) + .5;
  return texture2D(uSky, vec2(turnOf(way), row / uSkyRows.w)).rgb;
}
vec3 through(float km) { return exp(-LOSS * km); }
`;

export const AMBIENT_GLSL = /* glsl */ `
uniform sampler2D uAround;
vec3 aroundAt(vec3 n) {
  vec3 share = n * n;
  vec3 x = texelFetch(uAround, ivec2(n.x < 0. ? 1 : 0, 0), 0).rgb;
  vec3 y = texelFetch(uAround, ivec2(n.y < 0. ? 3 : 2, 0), 0).rgb;
  vec3 z = texelFetch(uAround, ivec2(n.z < 0. ? 5 : 4, 0), 0).rgb;
  return x * share.x + y * share.y + z * share.z;
}
`;

export const HORIZON_GLSL = /* glsl */ `
const float CURVE = ${f(CURVE_PER_M)};
`;
