import { fixedNormal } from '../../../model';
import { f, vec3 } from './glsl';

type Storm = readonly [latitude: number, longitude: number, size: number];

const STORMS: readonly Storm[] = [
  [57, -27, 0.2],
  [63, 18, 0.13],
  [52, -152, 0.2],
  [46, 158, 0.16],
  [-50, -12, 0.23],
  [-55, 52, 0.24],
  [-48, 104, 0.2],
  [-56, 165, 0.24],
  [-52, -78, 0.22],
  [-44, -128, 0.2],
  [19, -61, 0.07],
  [21, 132, 0.08],
];

const CLEAR: readonly (readonly [latitude: number, longitude: number, degrees: number])[] = [
  [27, -2, 15],
  [27, 18, 15],
  [24, 34, 13],
  [22, 47, 14],
  [38, -3, 9],
  [36, 14, 12],
  [35, 32, 11],
  [32, 55, 12],
  [-22, 20, 9],
  [-24, 133, 12],
];

const storms = STORMS.map(
  ([latitude, longitude, size]) =>
    `storm(p, bands, ${vec3(fixedNormal({ latitude, longitude }))}, ${f(size)}, ${f(latitude < 0 ? -1 : 1)});`,
).join('\n  ');

const clear = CLEAR.map(
  ([latitude, longitude, degrees]) =>
    `clear = max(clear, smoothstep(${f(Math.cos((degrees * 1.45 * Math.PI) / 180))}, ${f(Math.cos((degrees * 0.55 * Math.PI) / 180))}, dot(g, ${vec3(fixedNormal({ latitude, longitude }))})));`,
).join('\n  ');

export const WEATHER_VERTEX = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 0., 1.); }
`;

export const WEATHER_FRAGMENT = /* glsl */ `
uniform vec2 uSize;
vec3 cornerAt(vec3 p) {
  p = fract(p * vec3(.1031, .1030, .0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx) * 2. - 1.;
}
float noiseAt(vec3 p) {
  vec3 i = floor(p);
  vec3 r = p - i;
  vec3 u = r * r * r * (r * (r * 6. - 15.) + 10.);
  vec2 o = vec2(0., 1.);
  return mix(
    mix(mix(dot(cornerAt(i), r), dot(cornerAt(i + o.yxx), r - o.yxx), u.x),
      mix(dot(cornerAt(i + o.xyx), r - o.xyx), dot(cornerAt(i + o.yyx), r - o.yyx), u.x), u.y),
    mix(mix(dot(cornerAt(i + o.xxy), r - o.xxy), dot(cornerAt(i + o.yxy), r - o.yxy), u.x),
      mix(dot(cornerAt(i + o.xyy), r - o.xyy), dot(cornerAt(i + 1.), r - 1.), u.x), u.y), u.z);
}
const mat3 TURN = mat3(0., .8, .6, -.8, .36, -.48, -.6, -.48, .64);
float cloudy(vec3 p, int octaves, float gain) {
  float all = 0.;
  float weight = 1.;
  for (int i = 0; i < octaves; i++) {
    all += weight * noiseAt(p);
    p = TURN * p * 2.07 + 3.7;
    weight *= gain;
  }
  return all;
}
void storm(inout vec3 p, inout float bands, vec3 centre, float size, float sense) {
  vec3 away = p - centre;
  float r = length(away) / size;
  if (r > 3.) return;
  vec3 east = normalize(cross(vec3(0., 1., 0.), centre));
  float angle = atan(dot(away, cross(centre, east)), dot(away, east)) * sense;
  float arm = cos(angle - 2.7 * log(r + .06) + 1.);
  bands += smoothstep(-.1, .9, arm) * smoothstep(1.9, .7, r) * smoothstep(.02, .3, r) * .62;
  bands -= smoothstep(.2, 1., -arm) * smoothstep(1.7, .6, r) * .32;
  float turn = sense * 2.1 * exp(-r * r * .9) / (r + .4);
  p = p * cos(turn) + cross(centre, p) * sin(turn) + centre * dot(centre, p) * (1. - cos(turn));
}
void main() {
  vec2 at = gl_FragCoord.xy / uSize;
  float latitude = (.5 - at.y) * 3.14159265;
  float longitude = (at.x - .5) * 6.2831853;
  vec3 g = vec3(cos(latitude) * cos(longitude), sin(latitude), -cos(latitude) * sin(longitude));
  vec3 p = g;
  float bands = 0.;
  ${storms}
  float streak = 0.;
  for (int i = 0; i < 7; i++) {
    vec3 q = p * 2.3 + 1.7;
    vec2 e = vec2(.08, 0.);
    float here = noiseAt(q) + .4 * noiseAt(q * 2.6);
    vec3 slope = vec3(noiseAt(q + e.xyy) + .4 * noiseAt((q + e.xyy) * 2.6), noiseAt(q + e.yxy) + .4 * noiseAt((q + e.yxy) * 2.6), noiseAt(q + e.yyx) + .4 * noiseAt((q + e.yyx) * 2.6)) - here;
    p += cross(g, slope) * .16;
    streak += noiseAt(p * 33.);
  }
  float clear = 0.;
  ${clear}
  float north = sin(latitude);
  float rain = exp(-pow((north - .14 - .3 * cloudy(g * 1.9 + 31., 2, .5)) / .1, 2.));
  float dry = exp(-pow((north - .46) / .13, 2.)) + exp(-pow((north + .36) / .15, 2.));
  float poles = smoothstep(.62, .85, abs(north));
  float wide = cloudy(p * 2.1 + 5., 3, .5);
  float middle = cloudy(p * vec3(6., 8., 6.), 5, .62);
  float fold = 1. - 2. * abs(cloudy(p * vec3(3.4, 4.6, 3.4) + 11., 4, .55));
  float puffs = cloudy(g * 23. + p * 9., 4, .68);
  float cells = 1. - 2.6 * abs(cloudy(g * 47. + middle * .6, 3, .6));
  float thick = .33 + wide * .8 + middle * .62 + bands * .9 + .12 * poles - .2 * dry;
  thick += .26 * (fold - .72) + rain * (.03 + .75 * puffs + .3 * wide);
  thick += .34 * puffs + .13 * (cells - .45);
  thick -= clear * .55;
  float thread = 1. - 3.4 * abs(cloudy(p * vec3(4., 8., 4.) + 21., 5, .62));
  float high = .5 * thread + streak * .3 + .5 * wide + .35 * puffs - .17 - .16 * clear;
  float fine = .5 + .55 * cloudy(g * 34. + p * 8., 5, .66);
  gl_FragColor = vec4(clamp(vec3(thick, high, fine), 0., 1.), 1.);
}
`;
