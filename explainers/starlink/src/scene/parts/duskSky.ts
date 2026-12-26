import { DUSK } from '../../theme';
import { SUN } from '../../model/layout';
import { toneOf, vec3 } from './glsl';

export const DUSK_GLSL = /* glsl */ `
const vec3 SUNSET = ${vec3(SUN)};
const vec3 SKY_TOP = ${toneOf(DUSK.top)};
const vec3 SKY_MIDDLE = ${toneOf(DUSK.middle)};
const vec3 SKY_HORIZON = ${toneOf(DUSK.horizon)};
const vec3 SKY_ROSE = ${toneOf(DUSK.rose)};

float towardSunset(vec3 ray) {
  vec2 flat2 = ray.xz / max(length(ray.xz), 1e-4);
  return dot(flat2, SUNSET.xz / length(SUNSET.xz));
}
vec3 skyAt(vec3 ray) {
  float high = max(ray.y, 0.);
  float side = towardSunset(ray);
  float warm = smoothstep(-.55, 1., side);
  vec3 sky = mix(SKY_MIDDLE * .82, SKY_TOP * .55, smoothstep(.02, .5, high));
  sky = mix(sky, SKY_ROSE * mix(.42, .86, warm), exp(-high * mix(15., 9.5, warm)) * mix(.55, .92, warm));
  sky = mix(sky, SKY_HORIZON * mix(.55, 1.12, warm * warm), exp(-high * mix(38., 17., warm)) * warm * warm * .96);
  float apart = distance(ray, SUNSET);
  sky += vec3(1., .40, .10) * (.42 * exp(-apart * 3.8) + 1.2 * exp(-apart * 10.));
  return sky;
}
vec3 farSea(vec3 ray) {
  vec3 above = skyAt(normalize(vec3(ray.x, .17, ray.z)));
  vec3 low = skyAt(normalize(vec3(ray.x, .05, ray.z)));
  return mix(above, low, .32) * vec3(.5, .55, .62);
}
`;
