import { NOISE_GLSL } from './earth';
import { SITE_GLSL } from './earth';
import { DITHER_GLSL, OUTPUT_GLSL } from './glsl';
import { SEA_GLSL } from './sea';

export const PATCH_REACH = 420;

export const PATCH_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uSplash;
varying vec3 vWorld;
varying vec2 vSlope;
varying float vCrest;
void swing(vec2 way, float size, float tall, float pace, inout vec3 at, inout vec2 slope, inout float crest, float calm) {
  float k = 6.2831853 / size;
  float phase = dot(way, position.xz) * k + uTime * pace;
  float c = cos(phase);
  float s = sin(phase);
  at.y += tall * calm * s;
  at.xz -= way * tall * calm * c * .7;
  slope += way * k * tall * calm * c;
  crest += tall * s;
}
void main() {
  vec3 at = position;
  vec2 slope = vec2(0.);
  float crest = 0.;
  float r = length(position.xz);
  float calm = smoothstep(${PATCH_REACH.toFixed(1)}, 120., r) * smoothstep(1.5, 9., r);
  swing(normalize(vec2(1., .35)), 23., .26, 1.1, at, slope, crest, calm);
  swing(normalize(vec2(.6, -.8)), 13.7, .15, 1.5, at, slope, crest, calm);
  swing(normalize(vec2(-.25, 1.)), 8.3, .085, 1.9, at, slope, crest, calm);
  swing(normalize(vec2(.9, .8)), 41., .34, .8, at, slope, crest, calm);
  float ring = 3. + uSplash * 34.;
  float push = exp(-pow((r - ring) / (1.2 + uSplash * 5.), 2.)) * .9 * exp(-uSplash * 3.5) * step(.0001, uSplash);
  at.y += push;
  crest += push;
  vec4 world = modelMatrix * vec4(at, 1.);
  vWorld = world.xyz;
  vSlope = slope;
  vCrest = crest;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const PATCH_FRAGMENT = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uUp;
uniform vec3 uSunTone;
uniform vec3 uSkyLow;
uniform vec3 uSkyHigh;
uniform vec3 uSkyGlow;
uniform vec3 uGlowWay;
uniform float uTime;
uniform float uPixel;
uniform float uSplash;
varying vec3 vWorld;
varying vec2 vSlope;
varying float vCrest;
${NOISE_GLSL}
${SITE_GLSL}
${SEA_GLSL}
${DITHER_GLSL}
void main() {
  vec3 away = vWorld - cameraPosition;
  float far = length(away);
  vec3 d = away / far;
  vec2 m = vWorld.xz;
  float r = length(m);
  float unit = far * uPixel / sqrt(max(-d.y, .02));
  vec2 chop = waveOf(m, 7.3, .3, unit) * .55 + waveOf(m, 19., 1.9, unit) * .34 + waveOf(m, 1.13, 1.2, unit) * .4 + waveOf(m, 2.9, 2.6, unit) * .45;
  vec3 broad = swellAt(m, unit) * .34;
  vec3 n = normalize(vec3(broad.xz + chop - vSlope * .8, 1.).xzy);
  vec3 fill = (uSkyHigh + uSkyLow) * 1.4;
  vec3 colour = openSea(m, n, d, uSunTone, fill, unit);
  vec4 lace = siteNoise(m + uTime * .3, 5.3, unit);
  vec4 patch_ = siteNoise(m, 23., unit);
  vec4 bubbles = siteNoise(m - uTime * .2 + lace.rg, 1.7, unit);
  float web = 1. - abs(lace.g - .5) * 2.6 - abs(bubbles.r - .5) * 1.6;
  float foam = smoothstep(.55, .95, vCrest * .62 + (patch_.r - .5) * .9 + (lace.r - .5) * .9 + (bubbles.g - .5) * .7) * .32;
  float landed = step(.0001, uSplash);
  float rim = landed * exp(-pow(max(r - 2.6, 0.) / (1.1 + uSplash * 3.2), 2.)) * smoothstep(.38, .95, web + .5 * exp(-max(r - 2.6, 0.) * .8));
  foam = clamp(foam + rim * (1.05 - .5 * uSplash), 0., 1.) * smoothstep(1.2, .05, unit);
  colour = mix(colour, vec3(.72, .84, .94) * (uSunTone * .3183 * (.3 + .7 * max(dot(n, uSun), 0.)) + uSkyHigh * .8 + uSkyLow * .3), foam);
  gl_FragColor = vec4(colour, 1.);
  ${OUTPUT_GLSL}
  gl_FragColor.rgb = dithered(gl_FragColor.rgb);
  gl_FragColor.a = smoothstep(${PATCH_REACH.toFixed(1)}, 150., r);
}
`;
