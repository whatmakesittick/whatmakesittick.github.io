import { MOON_RADIUS } from '../../../model';
import { f } from './glsl';

export const BEHIND_THE_MOON = /* glsl */ `
uniform vec3 uMoon;
uniform vec2 uSpread;
uniform float uDeep;
vec2 behindTheMoon(vec3 place) {
  float down = uMoon.z - place.z;
  float r = length(place.xy - uMoon.xy);
  float pale = ${f(MOON_RADIUS + 0.02)} + uSpread.x * max(down, 0.);
  float dark = ${f(MOON_RADIUS)} + uSpread.y * down;
  float left = clamp((r - dark) / (pale - dark), 0., 1.);
  left = mix(.4, 1., pow(left * left * (3. - 2. * left), uDeep)) * smoothstep(-.035, .035, r - dark);
  float behind = smoothstep(-.02, .06, down);
  return vec2(mix(1., left, behind), behind * smoothstep(.03, -.02, r - dark));
}
`;
