import { MIRROR } from '../constants';
import { f } from './glsl';

export const MIRROR_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy * .5 + .5;
  gl_Position = vec4(position.xy, 0., 1.);
}
`;

export const MIRROR_FRAGMENT = /* glsl */ `
varying vec2 vAt;
uniform sampler2D uPicture, uGlow;
uniform mat4 uLens;
uniform vec3 uRight, uAhead;
uniform float uHush;
void main() {
  vec2 ahead = normalize(uAhead.xz);
  vec2 way = normalize(ahead + uRight.xz * (vAt.x * 2. - 1.) * ${f(MIRROR.wide)});
  float low = vAt.y * vAt.y * ${f(MIRROR.high)};
  vec3 sum = vec3(0.);
  float all = 0.;
  for (int tap = 0; tap < TAPS; tap++) {
    float share = (float(tap) + .5) / float(TAPS);
    float up = min(low + share * ${f(MIRROR.streak)}, .98);
    vec4 clip = uLens * vec4(way.x * sqrt(1. - up * up), up, way.y * sqrt(1. - up * up), 0.);
    vec2 at = clip.xy / max(clip.w, 1e-3) * .5 + .5;
    float inside = smoothstep(1.5, .95, at.y) * smoothstep(-.25, .02, at.x) * smoothstep(1.25, .98, at.x);
    at = clamp(at, 0., 1.);
    float weight = exp(-share * 2.4);
    sum += (texture2D(uPicture, at).rgb * .75 + texture2D(uGlow, at).rgb * .25) * inside * weight;
    all += weight;
  }
  gl_FragColor = vec4(sum * uHush / all, 1.);
}
`;

export const MIRRORED_GLSL = /* glsl */ `
uniform sampler2D uMirror;
uniform vec3 uRight, uAhead;
vec3 mirrored(vec3 way) {
  vec2 ahead = normalize(uAhead.xz);
  float aside = dot(way.xz, uRight.xz) / max(dot(way.xz, ahead), .2) / ${f(MIRROR.wide)};
  return texture2D(uMirror, vec2(aside * .5 + .5, sqrt(clamp(way.y / ${f(MIRROR.high)}, 0., 1.)))).rgb;
}
`;
