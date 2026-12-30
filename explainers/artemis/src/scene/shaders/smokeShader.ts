import { FIRE } from '../../theme';
import { AROUND_GLSL } from './around';
import { DITHER_GLSL, OUTPUT_GLSL, toneOf } from './glsl';

export const SMOKE_VERTEX = /* glsl */ `
attribute vec4 aPlace;
attribute vec4 aLook;
attribute vec2 aLight;
varying vec2 vAt;
varying vec4 vLook;
varying vec2 vLight;
varying vec3 vWorld;
varying vec3 vRight;
varying vec3 vRise;
varying vec3 vToward;
varying float vSize;
void main() {
  vAt = position.xy * 2.;
  vLook = aLook;
  vLight = aLight;
  vSize = aPlace.w;
  vRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vRise = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 centre = (modelMatrix * vec4(aPlace.xyz, 1.)).xyz;
  vToward = normalize(cameraPosition - centre);
  vWorld = centre + (vRight * position.x + vRise * position.y) * aPlace.w * 2.;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}
`;

export const SMOKE_FRAGMENT = /* glsl */ `
uniform highp sampler3D uNoise;
uniform vec3 uSun;
uniform vec3 uUp;
uniform vec3 uSunTone;
uniform float uGroundY;
uniform vec3 uFireAt;
uniform float uTime;
varying vec2 vAt;
varying vec4 vLook;
varying vec2 vLight;
varying vec3 vWorld;
varying vec3 vRight;
varying vec3 vRise;
varying vec3 vToward;
varying float vSize;
const vec3 GLOW_NEAR = ${toneOf(FIRE.middle)};
const vec3 GLOW_FAR = ${toneOf(FIRE.edge)};
${AROUND_GLSL}
${DITHER_GLSL}
void main() {
  float r = length(vAt);
  if (r > 1.) discard;
  float soft = smoothstep(1.5, 11., vLook.y);
  float wisp = step(vLook.w, -.5);
  vec3 seed = vec3(vLook.x * 7.3, vLook.x * 3.1 + .2, vLook.x * 11.7);
  vec3 spot = vec3(vAt * mix(.30, .24, soft), vLook.y * .04 + uTime * .006) + seed;
  vec4 wide = texture(uNoise, spot * .7);
  vec4 fine = texture(uNoise, spot * 2.1 + wide.rgb * .24);
  vec4 tiny = texture(uNoise, spot * 5.7 + fine.rgb * .13);
  float lumps = (wide.r - .5) * .95 + (fine.r - .5) * .6 + (tiny.r - .5) * mix(.34, .2, soft);
  float bulge = sqrt(max(1. - r * r, 0.));
  float body = 1. - r + lumps * .9;
  float cover = smoothstep(.05, mix(.26, .72, soft) + .35 * wisp, body) * smoothstep(1., .74 - .4 * wisp, r);
  float lift = vWorld.y - uGroundY;
  cover *= smoothstep(-.02, .3, lift / vSize) * vLook.z;
  if (cover < .004) discard;
  vec2 lean = vAt * 1.05 + (wide.gb - .5) * 1.1 + (fine.gb - .5) * 1.5 + (tiny.gb - .5) * .7;
  lean = mix(lean, vAt * .8 + (wide.gb - .5) * .7 + (fine.gb - .5) * .5, wisp);
  vec3 n = normalize(vRight * lean.x + vRise * lean.y + vToward * (bulge * .8 + .12));
  float hollow = clamp(.55 + lumps * mix(1.7, .7, wisp), .12 + .3 * wisp, 1.2);
  float sunny = dot(n, uSun);
  float direct = smoothstep(mix(-.32, -1.1, wisp), .85, sunny) * vLight.x;
  direct *= mix(1., hollow * 1.15, .6);
  float edge = pow(max(dot(-vToward, uSun), 0.), 4.) * (1. - cover) * vLight.x;
  vec3 tone = mix(vec3(.94, .94, .95), vec3(.80, .74, .68), max(vLook.w, 0.));
  float whiter = dot(uSunTone, vec3(.4, .4, .2));
  vec3 light = mix(uSunTone, vec3(whiter), .2) * .3183 * (direct * mix(1.3, 1.75, wisp) + edge);
  float open_ = .5 + .5 * n.y;
  light += aroundAt(n, .9) * (.34 + .42 * hollow) * (.62 + .38 * open_) * mix(.72, 1., vLight.x);
  vec3 toFire = normalize(uFireAt - vWorld);
  float facing = clamp(.42 + .75 * dot(n, toFire), .06, 1.15);
  float heat = vLight.y;
  float bathed = clamp(heat * .9, 0., 1.);
  vec3 fire = mix(GLOW_FAR, GLOW_NEAR, clamp(heat * .8, 0., 1.)) * heat * facing * (.75 + .5 * hollow);
  vec3 colour = tone * light * mix(vec3(1.), vec3(1., .7, .42), bathed) + fire;
  gl_FragColor = vec4(colour, 1.);
  ${OUTPUT_GLSL}
  gl_FragColor = vec4(dithered(gl_FragColor.rgb) * cover, cover);
}
`;
