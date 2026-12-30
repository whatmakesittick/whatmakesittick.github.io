import { OUTPUT_GLSL, toneOf } from './glsl';

export const GHOST_VERTEX = /* glsl */ `
uniform float uBehind;
varying vec3 vFacing;
varying vec3 vToEye;
varying float vAlong;
void main() {
  vec4 view = modelViewMatrix * vec4(position, 1.);
  vFacing = normalMatrix * normal;
  vToEye = -view.xyz;
  vAlong = position.y;
  gl_Position = projectionMatrix * view;
  gl_Position.z = mix(gl_Position.z, gl_Position.w * .999999, uBehind);
}
`;

export const GHOST_FRAGMENT = (tone: string): string => /* glsl */ `
uniform float uShown;
varying vec3 vFacing;
varying vec3 vToEye;
varying float vAlong;
void main() {
  float facing = abs(dot(normalize(vFacing), normalize(vToEye)));
  float rim = pow(1. - facing, 3.2);
  float line = smoothstep(.72, .97, 1. - facing);
  float power = (.035 + .22 * rim + .5 * line) * uShown;
  gl_FragColor = vec4(${toneOf(tone)} * power, 1.);
  ${OUTPUT_GLSL}
  gl_FragColor.a = power * .3;
}
`;
