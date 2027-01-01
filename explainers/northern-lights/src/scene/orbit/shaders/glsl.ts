export { NOISE } from '../../aurora/shaders/band';
export { GRAIN, STRETCHED, f, tone } from '../../field/shaders/glsl';

export const HIDDEN = /* glsl */ `
uniform vec3 uEye;
float clearOfTheEarth(vec3 place) {
  vec3 ray = place - uEye;
  float far = length(ray);
  ray /= far;
  float middle = -dot(uEye, ray);
  float beside = length(uEye + ray * middle);
  return 1. - step(middle, far) * smoothstep(1.001, .996, beside);
}
`;
