import { LEFT_AT } from '../../shadowGlsl';
import { DITHER, FINISH } from './glsl';

export const TRACK_VERTEX = /* glsl */ `
attribute vec2 aLane;
varying vec2 vLane;
varying vec3 vPlace;
void main() {
  vLane = aLane;
  vec4 place = modelMatrix * vec4(position, 1.);
  vPlace = place.xyz;
  gl_Position = projectionMatrix * viewMatrix * place;
}
`;

export const TRACK_FRAGMENT = /* glsl */ `
uniform vec3 uTone;
uniform float uPower;
varying vec2 vLane;
varying vec3 vPlace;
${LEFT_AT}
${DITHER}
void main() {
  float wide = max(fwidth(vLane.x), 1e-4);
  float side = abs(vLane.x);
  float body = smoothstep(1., 1. - max(wide * 1.5, .1), side);
  float middle = smoothstep(wide * 1.4 + .01, wide * .4, side);
  float glow = exp(-side * side * 9.);
  float clear = smoothstep(0., .05, leftAt(vPlace)) * smoothstep(0., .04, .5 - abs(vLane.y - .5));
  float alpha = body * (.17 + .13 * side * side + .16 * glow) + middle * .62;
  gl_FragColor = vec4(uTone, min(alpha, 1.) * uPower * clear);
  ${FINISH}
}
`;
