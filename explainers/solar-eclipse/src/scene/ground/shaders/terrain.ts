import { EARTH_KM, STANDPOINT } from '../../../model';
import { LEFT_AT } from '../../shadowGlsl';
import { HORIZON_M } from '../constants';
import { TONES } from '../finishes';
import { AIR_GLSL, AMBIENT_GLSL, TONE_GLSL } from './air';
import { f, toneOf } from './glsl';
import { SHADE_GLSL } from './shade';

export const TERRAIN_VERTEX = /* glsl */ `
attribute float aHeight;
varying vec3 vAt;
varying vec3 vNormal;
varying float vHeight;
varying float vLeft;
uniform vec3 uStand;
uniform vec3 uEast;
uniform vec3 uNorth;
uniform vec3 uUp;
${LEFT_AT}
void main() {
  vAt = position;
  vNormal = normal;
  vHeight = aHeight;
  vLeft = leftAt(uStand + (uEast * position.x - uNorth * position.z + uUp * aHeight) * ${f(0.001 / EARTH_KM)});
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
}
`;

export const TERRAIN_FRAGMENT = /* glsl */ `
varying vec3 vAt;
varying vec3 vNormal;
varying float vHeight;
varying float vLeft;
uniform sampler2D uNoise;
uniform float uTime;
${TONE_GLSL}
${AIR_GLSL}
${AMBIENT_GLSL}
${SHADE_GLSL}
const float EYE = ${f(STANDPOINT.eyeM)};
void main() {
  vec3 away = vAt - vec3(0., EYE, 0.);
  float far = length(away.xz);
  vec3 n = normalize(vNormal);
  vec3 tone;
  float reach = 1.;
#ifdef FAR
  if (vHeight < 1.5 || (far > ${f(HORIZON_M)} && away.y / far < ${f((-2 * STANDPOINT.eyeM) / HORIZON_M)})) discard;
  vec4 wide = texture2D(uNoise, vAt.xz * .00013);
  vec4 mid = texture2D(uNoise, vAt.xz * vec2(.0009, .0011) + vHeight * .0007);
  vec4 fine = texture2D(uNoise, mat2(.0031, -.0019, .0017, .0029) * vAt.xz + vHeight * vec2(.0021, .0058));
  n = normalize(n + vec3(mid.r - .5, 0., mid.g - .5) * 1.5 + vec3(fine.r - .5, 0., fine.r - .5) * .9);
  float steep = 1. - normalize(vNormal).y;
  float wood = smoothstep(.46, .6, mid.b * .6 + wide.b * .4) * (1. - smoothstep(500., 800., vHeight));
  float rock = smoothstep(.16, .34, steep + (fine.b - .5) * .35 + vHeight * .00016);
  tone = mix(${toneOf(TONES.dryGrass)}, ${toneOf(TONES.pine)}, wood * .85);
  tone = mix(tone, ${toneOf(TONES.limestone)} * .9, rock);
  tone *= .7 + .6 * fine.b;
#else
  if (vHeight < .05 + .16 * sin(uTime * .7 + vAt.x * .4 + vAt.z * .3)) discard;
  vec4 wide = texture2D(uNoise, vAt.xz * .012);
  vec4 mid = texture2D(uNoise, vAt.xz * .083);
  vec4 fine = .5 * (texture2D(uNoise, mat2(.31, .19, -.19, .31) * vAt.xz + vHeight * .13) + texture2D(uNoise, mat2(.071, -.113, .113, .071) * vAt.xz));
  fine = (fine - .5) * 1.5 + .5;
  float steep = 1. - n.y;
  float shore = 1. - smoothstep(4.2, 6.4, vHeight + (mid.b - .5) * 3.4);
  float rock = max(shore, smoothstep(.12, .3, steep + (mid.b - .5) * .2));
  float path = smoothstep(.62, .7, wide.b * .5 + mid.b * .5);
  vec3 grass = mix(${toneOf(TONES.dryGrass)}, ${toneOf(TONES.pine)}, smoothstep(.42, .66, mid.b * .5 + wide.a * .5) * .75);
  grass = mix(grass, ${toneOf(TONES.drySoil)} * 1.1, path * .8);
  grass *= .5 + 1.0 * fine.b;
  float strata = texture2D(uNoise, vec2(dot(vAt.xz, vec2(.012, .03)), vHeight * .31 + dot(vAt.xz, vec2(.05, -.02)))).b;
  vec3 stone = mix(${toneOf(TONES.shoreRock)}, ${toneOf(TONES.limestone)}, smoothstep(.35, .75, strata * .6 + mid.b * .4) * .8);
  stone *= .45 + 1.1 * fine.b * (.6 + .8 * strata);
  tone = mix(grass, stone, rock);
  float wet = 1. - smoothstep(.5, 1.5, vHeight + (mid.b - .5) * .8);
  tone *= 1. - .55 * wet;
  n = normalize(n + vec3(mid.r - .5, 0., mid.g - .5) * (.5 + .9 * rock) + vec3(fine.r - .5, 0., fine.g - .5) * (.7 + .9 * rock));
  float foam = (1. - smoothstep(.12, .5, vHeight)) * smoothstep(.4, .6, fine.b + .15 * sin(uTime * .7 + vAt.x * .4));
  tone = mix(tone, vec3(.8), foam * .8);
  reach = sunReaches(vAt);
#endif
  vec3 light = tone * (uSunTone * vLeft * reach * max(dot(n, uSun), 0.) / PI + aroundAt(n));
  float km = far * .001;
  light = light * through(km) + airBefore(away.xz, km);
  gl_FragColor = vec4(seen(light), 1.);
  #include <colorspace_fragment>
}
`;
