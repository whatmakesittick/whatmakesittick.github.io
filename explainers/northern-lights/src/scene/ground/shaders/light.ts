import { SKY, SNOW } from '../../../theme';
import { AURORA_FILM } from '../../aurora';
import { toneOf } from './glsl';

export const LIGHT_GLSL = /* glsl */ `
uniform vec3 uSky, uSkyX, uSkyY, uSkyZ;
uniform vec3 uStarlight;
uniform float uNight, uEye, uPerKr;
uniform vec3 uWindow;
const vec3 LUMA = vec3(.24, .67, .09);
${AURORA_FILM}
vec3 litBy(vec3 n) {
  vec3 aurora = max(uSky + uSkyX * n.x + uSkyY * n.y + uSkyZ * n.z, 0.);
  return aurora + uStarlight * (.7 + .3 * n.y);
}
vec3 eyed(vec3 tone, float light) {
  if (uEye <= 0.) return tone;
  float share = smoothstep(.3, 1.7, log(max(light / uPerKr, 1e-3)) / 2.302585);
  float grey = dot(tone, LUMA);
  vec3 pale = mix(vec3(grey), tone, .72);
  vec3 dim = mix(grey * vec3(.80, .92, .98), pale, share);
  return mix(tone, dim, uEye);
}
vec3 landFilm(vec3 light) {
  float full = max(max(light.r, light.g), max(light.b, 1e-6));
  float seen = 1. - exp(-full);
  vec3 tint = light / full;
  return eyed(seen * mix(tint, vec3(1.), .14 * seen * seen), full) * mix(vec3(1.), vec3(.76, .95, 1.24), uEye);
}
vec3 skyTone(float height) {
  float up = clamp(height, 0., 1.);
  return mix(${toneOf(SKY.horizon)}, ${toneOf(SKY.zenith)}, up * (3. - up * (3. - up))) * uNight;
}
vec3 hazed(vec3 tone, float metres) {
  return mix(skyTone(0.) * .8, tone, exp(-metres * .00085));
}
`;

export const SNOW_TONE = toneOf(SNOW.lit);
