import { OUTPUT_GLSL } from './glsl';

export const FLAME_VERTEX = /* glsl */ `
attribute float aCore;
uniform vec3 uSize;
varying float vShare;
varying float vCore;
varying vec3 vFacing;
varying vec3 vToEye;
void main() {
  vShare = -position.y;
  vCore = aCore;
  float grown = mix(uSize.x, uSize.y, pow(vShare, .75)) * mix(1., .42, aCore);
  float long_ = uSize.z * mix(1., .55, aCore);
  vec3 place = vec3(position.x * grown, position.y * long_, position.z * grown);
  vec4 view = modelViewMatrix * vec4(place, 1.);
  vFacing = normalMatrix * vec3(position.x, .12, position.z);
  vToEye = -view.xyz;
  gl_Position = projectionMatrix * view;
}
`;

export const FLAME_FRAGMENT = /* glsl */ `
uniform vec3 uOuter;
uniform vec3 uInner;
uniform float uPower;
uniform float uTime;
varying float vShare;
varying float vCore;
varying vec3 vFacing;
varying vec3 vToEye;
void main() {
  float facing = abs(dot(normalize(vFacing), normalize(vToEye)));
  float body = pow(facing, mix(2.2, 1.3, vCore));
  float fade = exp(-vShare * mix(4.2, 5.5, vCore)) * smoothstep(1., .55, vShare);
  float cells = 1. + .3 * vCore * sin(vShare * 60. - uTime * 40.);
  float beat = 1. + .06 * sin(uTime * 47.) + .04 * sin(uTime * 83.);
  vec3 light = mix(uOuter * .55, uInner * 1.7, vCore) * body * fade * cells * beat * uPower;
  gl_FragColor = vec4(light, 1.);
  ${OUTPUT_GLSL}
  gl_FragColor.a = 0.;
}
`;
