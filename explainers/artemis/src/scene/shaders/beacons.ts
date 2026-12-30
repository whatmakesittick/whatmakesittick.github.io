import { AIR, FIRE, MOON, ROUTE } from '../../theme';
import { OUTPUT_GLSL, toneOf } from './glsl';

export const BEACON_VERTEX = /* glsl */ `
attribute vec3 aFacts;
uniform vec3 uPlaces[3];
uniform vec2 uView;
uniform float uDots;
varying vec2 vAt;
varying float vKind;
varying float vBody;
void main() {
  vKind = aFacts.x;
  vec4 here = projectionMatrix * modelViewMatrix * vec4(uPlaces[int(aFacts.x)], 1.);
  float body = aFacts.y * uView.y * projectionMatrix[1][1] * .5 / here.w / uDots;
  float reach = max(body * 3.4, aFacts.z);
  vBody = body / reach;
  vAt = position.xy;
  here.xy += position.xy * reach * uDots / uView * 2. * here.w;
  gl_Position = here;
}
`;

export const BEACON_FRAGMENT = /* glsl */ `
uniform float uTime;
varying vec2 vAt;
varying float vKind;
varying float vBody;
void main() {
  float r = length(vAt);
  float rim = smoothstep(1., .55, r);
  vec3 light;
  if (vKind < .5) {
    light = ${toneOf(AIR.rimDay)} * (exp(-max(r - vBody, 0.) * 6.) * .34 + exp(-max(r - vBody, 0.) * 26.) * .4) * smoothstep(vBody * .9, vBody * 1.04, r);
  } else if (vKind < 1.5) {
    light = ${toneOf(MOON.light)} * (exp(-max(r - vBody, 0.) * 6.) * .2 + exp(-max(r - vBody, 0.) * 24.) * .16) * smoothstep(vBody * .9, vBody * 1.04, r);
  } else {
    float beat = fract(uTime * .42);
    float ring = exp(-pow((r - .16 - beat * .72) * 22., 2.)) * (1. - beat) * .75;
    float heart = smoothstep(.115, .07, r);
    light = vec3(1., .97, .9) * heart * 1.6 + ${toneOf(FIRE.middle)} * exp(-r * r * 26.) * .75 + ${toneOf(ROUTE.real)} * ring;
  }
  gl_FragColor = vec4(light * rim, 1.);
  ${OUTPUT_GLSL}
  gl_FragColor.a = 0.;
}
`;
