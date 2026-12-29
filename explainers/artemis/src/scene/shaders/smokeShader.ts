import { AROUND_GLSL } from './around';
import { DITHER_GLSL, OUTPUT_GLSL, toneOf } from './glsl';
import { FIRE } from '../../theme';

export const SMOKE_VERTEX = /* glsl */ `
attribute vec4 aPlace;
attribute vec4 aLook;
varying vec2 vAt;
varying vec4 vLook;
varying vec3 vWorld;
varying vec3 vRight;
varying vec3 vRise;
varying vec3 vToward;
varying float vSize;
void main() {
  float turn = aLook.x * 6.2831853;
  vAt = position.xy * 2.;
  vLook = aLook;
  vSize = aPlace.w;
  vRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vRise = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vToward = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  vec3 centre = (modelMatrix * vec4(aPlace.xyz, 1.)).xyz;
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
uniform float uFirePower;
uniform vec3 uCloudAt;
uniform float uVent;
uniform float uTime;
varying vec2 vAt;
varying vec4 vLook;
varying vec3 vWorld;
varying vec3 vRight;
varying vec3 vRise;
varying vec3 vToward;
varying float vSize;
const vec3 GLOW_NEAR = ${toneOf(FIRE.middle)};
const vec3 GLOW_FAR = ${toneOf(FIRE.edge)};
const vec3 SHADE = vec3(.86, .84, 1.);
${AROUND_GLSL}
${DITHER_GLSL}
void main() {
  float r = length(vAt);
  if (r > 1.) discard;
  vec3 seed = vec3(vLook.x * 7.3, vLook.x * 3.1 + .2, vLook.x * 11.7);
  vec3 spot = vec3(vAt * .34, vLook.y * .05 + uTime * .006) + seed;
  vec4 wide = texture(uNoise, spot * .6);
  vec4 fine = texture(uNoise, spot * 1.9 + wide.rgb * .22);
  vec4 tiny = texture(uNoise, spot * 5.1 + fine.rgb * .12);
  float lumps = (wide.r - .5) * .9 + (fine.r - .5) * .62 + (tiny.r - .5) * .3;
  float body = 1. - r + lumps * .95;
  float cover = smoothstep(.07, .36, body) * smoothstep(1., .72, r);
  float lift = vWorld.y - uGroundY;
  cover *= smoothstep(-.02, .32, lift / vSize) * vLook.z;
  if (cover < .004) discard;
  float bulge = sqrt(max(1. - r * r, 0.));
  vec2 lean = vAt * .85 + vec2(fine.g - .5, fine.b - .5) * 1.5 + vec2(tiny.g - .5, tiny.b - .5) * .8 + (wide.gb - .5) * .7;
  vec3 n = normalize(vRight * lean.x + vRise * lean.y + vToward * (bulge * .75 + .22));
  vec3 outward = (vWorld - uCloudAt) / vec3(95., 42., 95.);
  vec3 form = normalize(outward + vec3(0., .25, 0.));
  n = normalize(n + form * .55);
  float deep = smoothstep(1.15, .1, length(outward));
  float sunny = dot(n, uSun);
  float hollow = clamp(.62 + lumps * 1.5, .25, 1.25);
  float direct = smoothstep(-.3, .95, sunny) * hollow * (1. - .5 * deep);
  float through = pow(max(dot(-vToward, uSun), 0.), 3.) * (1. - cover) * .8;
  vec3 tone = mix(vec3(.93, .93, .94), vec3(.86, .81, .76), vLook.w);
  vec3 pale = mix(uSunTone, vec3(dot(uSunTone, vec3(.45, .4, .15))), .45);
  vec3 light = pale * .3183 * (direct * 1.4 + through) + aroundAt(n, .9) * SHADE * (.6 + .5 * hollow) * (1. - .3 * deep);
  vec3 toFire = uFireAt - vWorld;
  float far = length(toFire);
  float reach = 1. / (1. + pow(far / 46., 2.4));
  float facing = clamp(.45 + .7 * dot(n, toFire / max(far, .01)), .1, 1.15);
  float thin = 1.3 - .55 * cover * hollow;
  vec3 fire = mix(GLOW_FAR, GLOW_NEAR, clamp(reach * 1.25 - .1, 0., 1.)) * reach * facing * uFirePower * thin;
  vec2 vent = vec2(vWorld.x - uCloudAt.x, abs(vWorld.z) - 58.) / vec2(24., 34.);
  float low = exp(-max(lift, 0.) / 17.);
  fire += GLOW_FAR * uVent * exp(-dot(vent, vent)) * low * (1.25 - .5 * hollow);
  float bathed = clamp(reach * uFirePower * .3, 0., 1.) * (.55 + .45 * facing);
  vec3 colour = tone * light * mix(vec3(1.), vec3(1., .66, .36), bathed) + fire;
  gl_FragColor = vec4(colour, 1.);
  ${OUTPUT_GLSL}
  gl_FragColor = vec4(dithered(gl_FragColor.rgb) * cover, cover);
}
`;
