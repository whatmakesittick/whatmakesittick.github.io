import { EARTH_POLE } from '../../../model';
import { AIR } from '../constants';
import { LEFT_AT } from '../../shadowGlsl';
import { DEVELOP, DITHER, FINISH, f } from './glsl';
import { SUNLIGHT } from './light';

export const AIR_VERTEX = /* glsl */ `
varying vec3 vPlace;
void main() {
  vec4 place = modelMatrix * vec4(position, 1.);
  vPlace = place.xyz;
  gl_Position = projectionMatrix * viewMatrix * place;
}
`;

export const AIR_FRAGMENT = /* glsl */ `
uniform vec3 uPole;
varying vec3 vPlace;
${LEFT_AT}
${DITHER}
${DEVELOP}
${SUNLIGHT}
vec3 rounded(vec3 p) { return p + uPole * dot(p, uPole) * ${f(1 / EARTH_POLE - 1)}; }
void main() {
  vec3 ray = normalize(vPlace - cameraPosition);
  vec3 eye = rounded(cameraPosition);
  vec3 d = normalize(rounded(ray));
  vec3 lowest = eye - d * dot(eye, d);
  float height = length(lowest) - 1.;
  float scale = clamp(length(cameraPosition) * ${f(AIR.perDistance)}, ${f(AIR.least)}, ${f(AIR.most)});
  float amount = exp(-max(height, 0.) / scale);
  vec3 light = airGlow(amount * .85, lowest.z, max(ray.z, 0.)) * 1.1;
  light *= eclipsed(leftAt(lowest));
  light *= smoothstep(0., .02, amount);
  gl_FragColor = vec4(developed(light), 1.);
  ${FINISH}
}
`;
