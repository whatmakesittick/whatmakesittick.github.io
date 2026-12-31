import { SNOW } from '../../../theme';
import { CLEAR_ICE, SHADOWS } from '../constants';
import { flatAt } from '../geometry/relief';
import { f, toneOf } from './glsl';
import { LIGHT_GLSL, SNOW_TONE } from './light';
import { MIRRORED_GLSL } from './mirror';

const patches = CLEAR_ICE.map((spot) => {
  const [x, z] = flatAt(spot);
  return `clear = max(clear, 1. - length((at - vec2(${f(x)}, ${f(z)})) / vec2(${f(spot.wide)}, ${f(spot.deep)})));`;
}).join('\n  ');

const shadows = SHADOWS.map((spot) => {
  const [x, z] = flatAt(spot);
  return `lit *= shadowOf(at - vec2(${f(x)}, ${f(z)}), ${f(spot.wide)}, ${f(spot.long)});`;
}).join('\n  ');

const SHADOW_GLSL = /* glsl */ `
uniform vec2 uFrom;
uniform float uShade;
float shadowOf(vec2 at, float wide, float long_) {
  float along = -dot(at, uFrom);
  float across = dot(at, vec2(-uFrom.y, uFrom.x));
  float spread = wide * (1. + .5 * max(along, 0.) / long_);
  float dark = exp(-across * across / (spread * spread)) * smoothstep(-wide, wide * .4, along) * smoothstep(long_, long_ * .1, along);
  return 1. - dark * uShade;
}
float litAt(vec2 at) {
  float lit = 1.;
  ${shadows}
  return lit;
}
`;

export const LAND_VERTEX = /* glsl */ `
attribute float aInland;
varying vec3 vAt;
varying vec3 vNormal;
varying float vInland;
#ifdef PLAIN
varying float vLit;
${SHADOW_GLSL}
#endif
void main() {
#ifdef PLAIN
  vLit = litAt(position.xz);
#endif
  vAt = position;
  vNormal = normal;
  vInland = aInland;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
}
`;

export const LAND_FRAGMENT = /* glsl */ `
#define ICE_TINT vec3(.42, 1., .92)
varying vec3 vAt;
varying vec3 vNormal;
varying float vInland;
uniform sampler2D uNoise;
uniform vec2 uDoor;
uniform float uTime;
#ifdef PLAIN
varying float vLit;
uniform vec2 uFrom;
uniform float uShade;
#else
${SHADOW_GLSL}
#endif
${LIGHT_GLSL}
${MIRRORED_GLSL}
float clearAt(vec2 at) {
  float clear = -1.;
  ${patches}
  return clear;
}
float chance(vec2 cell) {
  vec3 p = fract(cell.xyx * vec3(.1031, .1030, .0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
vec3 snowAt(vec3 view, float far, vec2 wind, vec4 broad, vec4 rib, vec4 fine) {
  float near = exp(-far * .045);
  vec2 slope = (rib.rg - .5) * vec2(1.5, 4.4);
  slope = vec2(slope.x * .72 - slope.y * .69, slope.x * .69 + slope.y * .72) * (.35 + .65 * near) + (fine.rg - .5) * .28 * near;
  vec3 n = normalize(vNormal + vec3(-slope.x, 0., -slope.y));
  float drift = texture2D(uNoise, wind * vec2(.017, .062) + rib.ba * .035 + .21).b;
  float width = max(fwidth(drift), .004);
  float crest = smoothstep(.5 - width, .5, drift) * smoothstep(.62, .5, drift);
  float hollow = smoothstep(.36, .49, drift) * (1. - smoothstep(.49, .5 + width, drift));
  float low = 1. - max(view.y, 0.);
  float toward = dot(-normalize(view.xz), uFrom) * uShade;
  float share = mix(.12, 1.7, low * low * low * low) * (1. + .6 * toward);
  vec3 aurora = max(uSky + uSkyX * n.x + uSkyY * n.y + uSkyZ * n.z, 0.);
  float form = (.45 + .55 * rib.b + .5 * broad.b) * (1. + .9 * crest - .35 * hollow);
#ifdef PLAIN
  form *= vLit;
#else
  form *= litAt(vAt.xz);
#endif
  vec3 light = (aurora * share + uStarlight * (.7 + .3 * n.y)) * form;
  float glint = step(.9955, chance(floor(vAt.xz * 46.))) * exp(-far * .11);
  return ${SNOW_TONE} * (light + glint * (aurora * 6. + uStarlight * 5.));
}
void main() {
  vec3 to = cameraPosition - vAt;
  float far = length(to);
  vec3 view = to / far;
  vec2 wind = vec2(vAt.x * .72 + vAt.z * .69, vAt.z * .72 - vAt.x * .69);
  vec4 broad = texture2D(uNoise, wind * vec2(.021, .055));
  vec4 rib = texture2D(uNoise, wind * vec2(.085, .31) + broad.ba * .12);
  vec4 fine = texture2D(uNoise, vAt.xz * .9);
  float snow = 1.;
  float lake = 1. - smoothstep(-.6, .5, vInland);
  if (lake > 0.) {
    float open = clearAt(vAt.xz) * 1.6 + (broad.b - .5) * 2.2 + (rib.b - .5) * 1.1;
    snow = 1. - lake * smoothstep(-.02, .14, open);
  }
  vec3 light = snow > 0. ? snowAt(view, far, wind, broad, rib, fine) : vec3(0.);
  float window = max(0., 1. - length((vAt.xz - uDoor.xy) / vec2(4.6, 5.4)));
  light += uWindow * window * window * ${SNOW_TONE};
  vec3 bare = vec3(0.);
  if (snow < 1.) {
    float near = exp(-far * .045);
    vec3 level = normalize(vec3((fine.r - .5) * .05 + (rib.r - .5) * .03, 1., (fine.g - .5) * .05));
    vec3 back = reflect(-view, level);
    back.y = max(back.y, .004);
    float fresnel = .05 + .95 * pow(1. - max(dot(view, level), 0.), 3.4);
    vec4 cell = texture2D(uNoise, vAt.xz * .13 + .37);
    vec4 split = texture2D(uNoise, vAt.xz * .047 + cell.rg * .09);
    float width = max(fwidth(split.b), .0012);
    float crack = (1. - smoothstep(0., .005 + width, abs(split.b - .5))) * .005 / (.005 + width);
    crack += .5 * (1. - smoothstep(0., .004 + width, abs(cell.a - .47))) * .004 / (.004 + width) * near;
    float bubble = smoothstep(.70, .80, fine.a) * smoothstep(.55, .7, cell.b) * near;
    vec3 above = litBy(vec3(0., 1., 0.));
    vec3 ice = ${toneOf(SNOW.ice)} * above * .3 + (crack * .7 + bubble * .2) * above * ${SNOW_TONE};
    vec3 streak = mirrored(back) * fresnel;
    float full = max(streak.r, max(streak.g, streak.b));
    streak *= .5 + 1.7 * smoothstep(.1, 1., full);
    bare = (eyed(auroraFilm(streak * ICE_TINT), full) + skyTone(back.y) * fresnel) * (1. - snow);
    light = mix(ice, light, snow);
  }
  float veil = texture2D(uNoise, wind * vec2(.016, .16) - vec2(uTime * .052, .0)).b;
#ifdef PLAIN
  veil *= .7 + .6 * rib.b;
#else
  veil *= .4 + 1.2 * texture2D(uNoise, wind * vec2(.05, .62) - vec2(uTime * .13, uTime * .004)).b;
#endif
  veil = smoothstep(.40, .78, veil) * smoothstep(2., 12., far) * (1. - smoothstep(110., 260., far));
  light = mix(light, ${SNOW_TONE} * litBy(vec3(0., 1., 0.)) * 1.1, veil * .4);
  bare *= 1. - veil * .4;
  vec3 tone = landFilm(light);
  gl_FragColor = vec4(hazed(tone + bare * (1. - tone), far), 1.);
  #include <colorspace_fragment>
}
`;
