import { TONE_GLSL } from './air';

export const LIGHTS_VERTEX = /* glsl */ `
attribute vec4 aLook;
attribute float aShown;
varying vec4 vLook;
varying float vShown;
uniform float uDots;
uniform float uLamp;
uniform float uFlash;
void main() {
  vLook = aLook;
  vShown = aShown < 0. ? (aShown < -1.5 ? uLamp * .3 + uFlash : uLamp) : aShown;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  gl_PointSize = aLook.w * uDots * (aShown < -1.5 ? .35 + .65 * uFlash : 1.);
  if (vShown < .004) gl_Position = vec4(2., 2., 2., 1.);
}
`;

export const LIGHTS_FRAGMENT = /* glsl */ `
varying vec4 vLook;
varying float vShown;
${TONE_GLSL}
void main() {
  vec2 at = gl_PointCoord - .5;
  float r = length(at) * 2.;
  float px = 2. / vLook.w;
  float heart = 1. - smoothstep(px * .2, px * 1.35, r);
  float glow = .3 * exp(-r * 5.5) + .5 * exp(-r * 16.);
  float cross_ = exp(-abs(at.x * at.y) * 900.) * exp(-r * 6.) * smoothstep(20., 60., vLook.w) * .6;
  float rim = smoothstep(1., .6, r);
  vec3 light = vLook.rgb * (heart * 1.2 + (glow + cross_) * smoothstep(3., 9., vLook.w)) * vShown * rim * (1. - uGlasses);
  gl_FragColor = vec4(light, 1.);
  #include <colorspace_fragment>
  gl_FragColor.a = 0.;
}
`;
