import { EYE_M } from '../../../model';
import { f } from './glsl';

export const UPRIGHT_GLSL = /* glsl */ `
uniform vec3 uRight, uAhead;
uniform float uShift;
vec3 upright(vec3 at) {
  vec3 from = at - cameraPosition;
  float low = dot(vec3(from.x, -${f(EYE_M)}, from.z), uAhead);
  float lift = at.y * uAhead.y / max(low, .35 * length(from.xz));
  return at + uRight * (dot(from, uRight) * lift * uShift);
}
`;
