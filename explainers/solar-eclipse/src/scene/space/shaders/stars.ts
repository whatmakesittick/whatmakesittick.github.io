import { FINISH, DITHER } from './glsl';

export const STARS_VERTEX = /* glsl */ `
attribute float aBright;
uniform float uDots;
varying vec3 vTone;
void main() {
  gl_PointSize = (1.1 + 1.7 * aBright) * uDots;
  float warmth = fract(position.x * 91.7);
  vTone = mix(vec3(.7, .82, 1.), vec3(1., .86, .7), warmth * warmth) * (.07 + .8 * aBright);
  gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
}
`;

export const STARS_FRAGMENT = /* glsl */ `
varying vec3 vTone;
${DITHER}
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  gl_FragColor = vec4(vTone * smoothstep(1., .1, r), 1.);
  ${FINISH}
}
`;
