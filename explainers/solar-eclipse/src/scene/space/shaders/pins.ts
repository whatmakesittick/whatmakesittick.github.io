import { FIELD_DEG } from '../../framing';
import { DITHER, FINISH, f } from './glsl';

const LEAST_SHARE_OF_FRAME = 0.045;
const HEIGHT = 0.05;
const FIELD_SLOPE = Math.tan((FIELD_DEG * Math.PI) / 360);

export const PIN_VERTEX = /* glsl */ `
attribute vec3 aAt;
attribute vec3 aUp;
attribute float aPower;
varying vec3 vCorner;
varying float vPower;
void main() {
  vCorner = position;
  vPower = aPower;
  vec3 at = (modelMatrix * vec4(aAt, 1.)).xyz;
  vec3 up = normalize(mat3(modelMatrix) * aUp);
  vec3 toEye = cameraPosition - at;
  float tall = max(${f(HEIGHT)}, length(toEye) * ${f(2 * FIELD_SLOPE * LEAST_SHARE_OF_FRAME)}) * (.3 + .7 * aPower);
  toEye = normalize(toEye);
  vec3 across = normalize(cross(vec3(.0123, 1., .0217), up));
  vec3 along = cross(up, across);
  vec3 place = at + up * .003;
  if (position.z < .5) place += (across * position.x + along * position.y) * tall * .5;
  else if (position.z < 1.5) place += up * tall * (position.y * .5 + .5) + normalize(cross(up, toEye) + 1e-5) * position.x * tall * .032;
  else {
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 top = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    place += up * tall + (right * position.x + top * position.y) * tall * .62 + toEye * .004;
  }
  gl_Position = aPower < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(place, 1.);
}
`;

export const PIN_FRAGMENT = /* glsl */ `
uniform vec3 uTone;
varying vec3 vCorner;
varying float vPower;
${DITHER}
void main() {
  vec2 at = vCorner.xy;
  float r = length(at);
  float wide = fwidth(r);
  float light = .9 * (1. - .4 * abs(at.x));
  float cover = .9;
  vec3 tone = uTone;
  if (vCorner.z < .5) {
    float ring = 1. - smoothstep(.04, .04 + wide * 1.2, abs(r - .74));
    float foot = exp(-r * r * 22.);
    float edge = smoothstep(1., .8, r);
    light = ring + foot * .9 + .06 * edge;
    cover = max(ring, max(foot * .8, .62 * edge));
  } else if (vCorner.z > 1.5) {
    float bead = 1. - smoothstep(.36 - wide, .36 + wide * .4, r);
    float shine = exp(-dot(at - vec2(-.1, .12), at - vec2(-.1, .12)) * 60.);
    float halo = exp(-r * r * 8.) * smoothstep(1., .6, r) * (1. - bead);
    tone = mix(tone, vec3(1.), bead * .75 * shine);
    light = bead * (1. - r * 1.2) + halo * .28;
    cover = bead + halo * 1.1;
  }
  gl_FragColor = vec4(tone * light * vPower, 1.);
  ${FINISH}
  gl_FragColor.a = cover * vPower;
}
`;
