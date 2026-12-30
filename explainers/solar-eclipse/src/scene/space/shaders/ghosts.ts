import { DITHER, FINISH, MAPPED } from './glsl';

export const GHOST_VERTEX = /* glsl */ `
attribute vec4 aTone;
varying vec3 vOut;
varying vec3 vToEye;
varying vec4 vTone;
void main() {
  vec4 place = modelMatrix * instanceMatrix * vec4(position, 1.);
  vOut = normal;
  vToEye = cameraPosition - place.xyz;
  vTone = aTone;
  gl_Position = aTone.a < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * place;
}
`;

export const GHOST_FRAGMENT = /* glsl */ `
uniform sampler2D uColour;
varying vec3 vOut;
varying vec3 vToEye;
varying vec4 vTone;
${DITHER}
${MAPPED}
void main() {
  vec3 n = normalize(vOut);
  float facing = max(dot(n, normalize(vToEye)), 0.);
  float lit = smoothstep(-.12, .75, n.z);
  vec2 at = mapAt(vec3(-n.z, n.y, n.x));
  float mottled = pow(textureGrad(uColour, at, wrapped(dFdx(at)), wrapped(dFdy(at))).g, 1.6) * 2.3;
  float rim = pow(1. - facing, 3.);
  gl_FragColor = vec4(vTone.rgb * (.07 + lit * mottled + rim * .22) * vTone.a, 1.);
  ${FINISH}
  gl_FragColor.a = .2 + .8 * vTone.a;
}
`;
