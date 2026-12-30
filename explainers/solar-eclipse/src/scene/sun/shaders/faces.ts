import { glslFloat } from '@core/scene/shaderPatch';
import { FACE_MAP } from '../constants';
import { SEA_COUNT, SPOT_COUNT } from '../surface';
import { NOISE } from './noise';

export const FACE_LEVEL = 0.7;

export const FACES_FRAGMENT = `
varying vec2 vAt;
uniform vec4 uSpots[${SPOT_COUNT}];
uniform vec4 uSeas[${SEA_COUNT}];
${NOISE}
float solid(vec3 p) {
  float low = floor(p.z), f = p.z - low;
  vec2 shift = vec2(37., 17.);
  return mix(noise(p.xy + shift * low), noise(p.xy + shift * (low + 1.)), f * f * (3. - 2. * f));
}
float cloudy(vec3 p) {
  return solid(p) * .5 + solid(p * 2.1 + 5.) * .3 + solid(p * 4.3 + 9.) * .2;
}
float surface(vec3 p) {
  float grain = .1 * (solid(p * 210.) - .5) + .09 * (solid(p * 95.) - .5) + .05 * (cloudy(p * 24.) - .5);
  float shade = 1., near = 0.;
  float ragged = cloudy(p * 65.) - .5, fringe = solid(p * 230.) - .5;
  for (int i = 0; i < ${SPOT_COUNT}; i++) {
    float away = distance(p, uSpots[i].xyz) / uSpots[i].w;
    near = max(near, exp(-away * .22));
    float rough = away * (1. + .8 * ragged);
    float skirt = smoothstep(1.12, .9, rough) * step(.012, uSpots[i].w);
    float core = smoothstep(.6, .42, rough);
    shade = min(shade, 1. - skirt * (.3 + .2 * fringe) - core * .55);
  }
  float edge = 1. - p.z;
  float bright = smoothstep(.55, .75, cloudy(p * 34.)) * near * edge * .5;
  return shade * (1. + grain + bright);
}
float nearSide(vec3 p) {
  float ragged = cloudy(p * 5.) - .5, dark = 0.;
  for (int i = 0; i < ${SEA_COUNT}; i++) {
    float away = distance(p, uSeas[i].xyz) / uSeas[i].w * (1. + 1.1 * ragged);
    dark += exp(-1.6 * away * away);
  }
  dark = smoothstep(.1, .75, dark + (cloudy(p * 11.) - .5) * .35);
  vec3 tycho = vec3(-.14, -.68, .72);
  float away = distance(p, tycho);
  float ray = pow(noise(vec2(atan(p.y - tycho.y, p.x - tycho.x) * 5., 2.)), 4.) * exp(-away * 1.6);
  float rough = cloudy(p * 15.) - .5;
  return .72 + .3 * rough - dark * (.22 + .18 * rough) + ray * .3 + .2 * exp(-away * 22.);
}
void main() {
  vec2 at = (vAt - .5) * ${glslFloat(FACE_MAP.room * 2, 3)};
  float far = length(at);
  if (far > 1.) at /= far * 1.0001;
  vec3 p = vec3(at, sqrt(1. - dot(at, at)));
  gl_FragColor = vec4(surface(p) * ${glslFloat(FACE_LEVEL, 2)}, nearSide(p), 0, 1);
}
`;
