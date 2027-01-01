import { HIDDEN, STRETCHED } from './glsl';

export const STROKE_VERTEX = /* glsl */ `
attribute vec3 aBefore;
attribute vec3 aAfter;
attribute vec2 aLook;
uniform float uWide;
varying float vSide;
varying float vCore;
varying float vPower;
varying vec3 vPlace;
${STRETCHED}
void main() {
  mat4 toClip = projectionMatrix * modelViewMatrix;
  vPlace = (modelMatrix * vec4(position, 1.)).xyz;
  vCore = max(uWide * uView.y / 600., .6);
  float reach = vCore + 1.2;
  vSide = aLook.x * reach;
  vPower = aLook.y;
  vec4 here = widened(toClip * vec4(position, 1.), toClip * vec4(aBefore, 1.), toClip * vec4(aAfter, 1.), aLook.x, reach);
  gl_Position = vec4(here.xy, 0., here.w);
}
`;

export const STROKE_FRAGMENT = /* glsl */ `
uniform vec3 uTone;
uniform float uShown;
varying float vSide;
varying float vCore;
varying float vPower;
varying vec3 vPlace;
${HIDDEN}
void main() {
  float line = smoothstep(vCore + .7, vCore - .5, abs(vSide));
  gl_FragColor = vec4(uTone, 1.);
  #include <colorspace_fragment>
  gl_FragColor.a = line * vPower * uShown * clearOfTheEarth(vPlace);
}
`;
