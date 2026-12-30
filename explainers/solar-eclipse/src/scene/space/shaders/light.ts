import { SPACE } from '../../../theme';
import { toneOf } from './glsl';

export const SUNLIGHT = /* glsl */ `
const vec3 LIMB = vec3(1.1, 2.7, 6.2);
const vec3 DUSK = ${toneOf(SPACE.airDusk)};
vec3 sunAt(float up) {
  return exp(-vec3(.035, .085, .19) / (max(up, 0.) + .035)) * smoothstep(-.09, .06, up);
}
vec3 airGlow(float amount, float up, float ahead) {
  vec3 sunny = sunAt(up + .03) * smoothstep(-.06, .3, up);
  vec3 dusk = DUSK * .8 * smoothstep(-.16, -.01, up) * smoothstep(.16, .01, up);
  vec3 blue = vec3(.02, .06, .17) * smoothstep(-.3, .05, up);
  return (1. - exp(-LIMB * amount)) * ((.8 + .3 * ahead * ahead) * sunny + dusk + blue);
}
vec3 eclipsed(float left) {
  vec3 warm = mix(vec3(1.), vec3(1.12, .8, .54), smoothstep(.5, .0, left));
  float seen = pow(left, mix(.86, 1.6, smoothstep(0., .45, left)));
  return seen * warm + vec3(.12, .052, .017) * (1. - exp(-left * 400.)) * exp(-left * 9.);
}
`;
