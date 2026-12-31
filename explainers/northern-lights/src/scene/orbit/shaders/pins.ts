import { FRAME_PX, PIN_PX } from '../constants';
import { f } from './glsl';

export const PIN_VERTEX = /* glsl */ `
attribute vec3 aAt;
attribute vec3 aLook;
uniform vec3 uEye;
uniform float uPixel;
uniform vec2 uView;
varying vec3 vCorner;
varying vec2 vLook;
void main() {
  vCorner = position;
  vLook = aLook.xy;
  vec3 up = normalize(aAt);
  float away = distance(aAt, uEye);
  float tall = away * uPixel * uView.y * ${f(PIN_PX / FRAME_PX)} * (.72 + .28 * aLook.y);
  vec3 place = aAt;
  vec3 toEye = (uEye - aAt) / away;
  vec3 across = normalize(cross(vec3(.012, 1., .021), up));
  vec3 along = cross(up, across);
  float open = aLook.x;
  if (position.z < .5) place += (across * position.x + along * position.y) * tall * mix(.27, .5, open);
  else if (position.z < 1.5) place += up * tall * (position.y * .5 + .5) + normalize(cross(up, toEye) + 1e-5) * position.x * tall * .05;
  else {
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 top = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    place += up * tall + (right * position.x + top * position.y) * tall * .5;
  }
  float risen = smoothstep(1., 1.035, dot(up, uEye));
  vLook.y *= risen;
  bool gone = vLook.y < .01 || (open > .5 && position.z > .5);
  vec4 here = projectionMatrix * viewMatrix * vec4(place, 1.);
  gl_Position = gone ? vec4(2., 2., 2., 1.) : vec4(here.xy, 0., here.w);
}
`;

export const PIN_FRAGMENT = /* glsl */ `
uniform vec3 uTone;
varying vec3 vCorner;
varying vec2 vLook;
void main() {
  float r = length(vCorner.xy);
  float soft = fwidth(r);
  float cover = .85 * smoothstep(1., .5, abs(vCorner.x));
  vec3 light = uTone * .8;
  if (vCorner.z < .5) {
    float ring = 1. - smoothstep(.05, .06 + soft * 1.1, abs(r - .74));
    cover = ring + (1. - vLook.x) * exp(-r * r * 30.);
    light = uTone;
  } else if (vCorner.z > 1.5) {
    float bead = 1. - smoothstep(.42 - soft, .42 + soft * .4, r);
    vec2 from = vCorner.xy - vec2(-.12, .14);
    cover = bead + .3 * exp(-r * r * 6.) * smoothstep(1., .6, r);
    light = mix(uTone * (1. - .5 * r), vec3(1.), .8 * exp(-dot(from, from) * 40.));
  }
  gl_FragColor = vec4(light, 1.);
  #include <colorspace_fragment>
  gl_FragColor.a = clamp(cover, 0., 1.) * vLook.y;
}
`;
