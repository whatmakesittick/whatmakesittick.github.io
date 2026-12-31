import { SMOKE } from '../constants';
import { f } from './glsl';
import { LIGHT_GLSL } from './light';
import { UPRIGHT_GLSL } from './upright';

export const SMOKE_VERTEX = /* glsl */ `
attribute float aPuff;
uniform vec3 uPipe;
uniform float uTime, uFocal;
varying float vThin;
varying float vWarm;
${UPRIGHT_GLSL}
void main() {
  float age = fract(aPuff + uTime * .045);
  float spin = aPuff * 41.;
  vec3 at = uPipe;
  at.x += ${f(SMOKE.blownM)} * age * sqrt(age) + .22 * sin(spin + age * 5.) * age;
  at.y += ${f(SMOKE.risesM)} * pow(age, .62) + .16 * sin(spin * 1.7 + age * 7.) * age;
  at.z += .8 * age + .3 * sin(spin * 2.3) * age;
  float size = .34 + 1.7 * pow(age, .8);
  vThin = smoothstep(0., .02, age) * (.45 * pow(1. - age, 1.5) + .45 * exp(-age * 6.));
  vWarm = exp(-age * 7.);
  vec4 place = viewMatrix * vec4(upright(at), 1.);
  gl_Position = projectionMatrix * place;
  gl_PointSize = size * uFocal / max(-place.z, 1.);
}
`;

export const SMOKE_FRAGMENT = /* glsl */ `
varying float vThin;
varying float vWarm;
${LIGHT_GLSL}
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  float cover = smoothstep(1., 0., r) * vThin;
  vec3 light = litBy(vec3(0., .8, .6)) * (.8 + .5 * vWarm) + vec3(.11, .046, .013) * vWarm;
  gl_FragColor = vec4(landFilm(light), cover);
  #include <colorspace_fragment>
}
`;
