import { FINISH, DITHER } from './glsl';

export const STARS_VERTEX = /* glsl */ `
attribute vec2 aBright;
uniform float uDots;
varying vec3 vTone;
void main() {
  float bright = aBright.x;
  gl_PointSize = (1.2 + 2.6 * bright) * uDots;
  float warmth = aBright.y;
  vec3 tone = mix(vec3(.55, .72, 1.), vec3(1., .97, .92), smoothstep(0., .45, warmth));
  tone = mix(tone, vec3(1., .66, .38), smoothstep(.62, 1., warmth));
  vTone = tone * (.085 + .9 * bright);
  gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
}
`;

export const STARS_FRAGMENT = /* glsl */ `
varying vec3 vTone;
${DITHER}
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  gl_FragColor = vec4(vTone * exp(-r * r * 4.) * smoothstep(1., .7, r) * 1.6, 1.);
  ${FINISH}
}
`;
