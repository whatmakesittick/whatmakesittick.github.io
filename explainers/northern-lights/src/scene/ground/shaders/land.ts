import { SNOW } from '../../../theme';
import { CLEAR_ICE } from '../constants';
import { flatAt } from '../geometry/relief';
import { f, toneOf } from './glsl';
import { LIGHT_GLSL, SNOW_TONE } from './light';

export const LAND_VERTEX = /* glsl */ `
attribute float aInland;
varying vec3 vAt;
varying vec3 vNormal;
varying float vInland;
void main() {
  vAt = position;
  vNormal = normal;
  vInland = aInland;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
}
`;

const patches = CLEAR_ICE.map((spot) => {
  const [x, z] = flatAt(spot);
  return `clear = max(clear, 1. - length((at - vec2(${f(x)}, ${f(z)})) / vec2(${f(spot.wide)}, ${f(spot.deep)})));`;
}).join('\n  ');

export const LAND_FRAGMENT = /* glsl */ `
varying vec3 vAt;
varying vec3 vNormal;
varying float vInland;
uniform sampler2D uPicture, uGlow, uNoise;
uniform mat4 uLens;
uniform vec3 uDoor;
${LIGHT_GLSL}
float clearAt(vec2 at) {
  float clear = -1.;
  ${patches}
  return clear;
}
vec3 mirrored(vec3 way, float rough) {
  vec3 sum = vec3(0.);
  float all = 0.;
  for (int tap = 0; tap < TAPS; tap++) {
    float share = (float(tap) + .5) / float(TAPS);
    float lift = share * share * rough;
    vec3 to = normalize(vec3(way.x, way.y + lift, way.z));
    vec4 clip = uLens * vec4(to, 0.);
    vec2 at = clip.xy / max(clip.w, 1e-3) * .5 + .5;
    float inside = smoothstep(1.25, .95, at.y);
    float weight = (1. - .72 * share) * share;
    vec3 seen = mix(texture2D(uGlow, clamp(at, .0, 1.)).rgb, texture2D(uPicture, clamp(at, .0, 1.)).rgb, .45 * (1. - share));
    sum += seen * inside * weight * exp(-.075 / (to.y + .035));
    all += weight;
  }
  return sum / all;
}
void main() {
  vec3 to = cameraPosition - vAt;
  float far = length(to);
  vec3 view = to / far;
  vec2 wind = vec2(vAt.x * .72 + vAt.z * .69, vAt.z * .72 - vAt.x * .69);
  vec4 broad = texture2D(uNoise, wind * vec2(.021, .055));
  vec4 rib = texture2D(uNoise, wind * vec2(.085, .31) + broad.ba * .12);
  vec4 fine = texture2D(uNoise, vAt.xz * .9);
  float near = exp(-far * .045);
  vec2 slope = (rib.rg - .5) * vec2(1.1, 3.1);
  slope = vec2(slope.x * .72 - slope.y * .69, slope.x * .69 + slope.y * .72) * (.35 + .65 * near) + (fine.rg - .5) * .28 * near;
  vec3 n = normalize(vNormal + vec3(-slope.x, 0., -slope.y));
  float snow = 1.;
  float lake = 1. - smoothstep(-.6, .5, vInland);
  if (lake > 0.) {
    float open = clearAt(vAt.xz) * 1.5 + (broad.b - .5) * 2.4 + (rib.b - .5) * 1.1;
    snow = 1. - lake * smoothstep(-.02, .16, open);
  }
  vec3 bare = vec3(0.);
  vec3 light = ${SNOW_TONE} * litBy(n) * (.82 + .3 * rib.b);
  float window = max(0., 1. - length((vAt.xz - uDoor.xy) / vec2(4.6, 5.4)));
  light += uWindow * window * window * ${SNOW_TONE};
  if (snow < 1.) {
    vec3 flat_ = normalize(vec3((fine.r - .5) * .035, 1., (fine.g - .5) * .035));
    vec3 back = reflect(-view, flat_);
    back.y = max(back.y, .004);
    float facing = max(dot(view, flat_), 0.);
    float fresnel = .035 + .965 * pow(1. - facing, 4.2);
    vec4 cell = texture2D(uNoise, vAt.xz * .13 + .37);
    vec4 split = texture2D(uNoise, vAt.xz * .047 + cell.rg * .09);
    float width = max(fwidth(split.b), .0012);
    float crack = (1. - smoothstep(0., .006 + width, abs(split.b - .5))) * .006 / (.006 + width);
    crack += .6 * (1. - smoothstep(0., .005 + width, abs(cell.a - .47))) * .005 / (.005 + width) * near;
    float bubble = smoothstep(.70, .80, fine.a) * smoothstep(.55, .7, cell.b) * near;
    vec3 deep = ${toneOf(SNOW.ice)} * litBy(vec3(0., 1., 0.)) * .55;
    vec3 ice = deep;
    vec3 shine = auroraFilm(mirrored(back, .62) * fresnel * 1.5) + skyTone(back.y) * fresnel;
    ice += (crack * .42 + bubble * .25) * litBy(vec3(0., 1., 0.)) * ${SNOW_TONE};
    light = mix(ice, light, snow);
    bare = shine * (1. - snow);
  }
  vec3 tone = landFilm(light);
  gl_FragColor = vec4(hazed(tone + bare * (1. - tone), far), 1.);
  #include <colorspace_fragment>
}
`;
