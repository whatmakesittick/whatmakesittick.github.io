import { THING_LIGHT_GLSL } from '../lightShader';
import { PIXEL_GLSL } from './airShader';

export const WHIRL_VERTEX = /* glsl */ `
${THING_LIGHT_GLSL}
${PIXEL_GLSL}
uniform vec4 uCentre;
uniform vec4 uTurns;
attribute vec4 aFlight;
attribute vec4 aPiece;
varying vec2 vAt;
varying vec3 vShape;
varying vec4 vTone;
const float BLUR_S = .16;
const float LIFE_S = 46.;
vec3 flown(float turn, float r, float up) {
  vec2 middle = mix(uCentre.xy, uCentre.zw, up / uTurns.w);
  return vec3(middle.x + r * cos(turn), up + uTurns.z, middle.y - r * sin(turn));
}
void main() {
  float life = fract(aFlight.z + uTime / LIFE_S);
  float up = uTurns.w * (.1 + .95 * life);
  float r = uTurns.x * (.42 + .5 * aFlight.x) * (1. + .07 * sin(uTime * .7 + aFlight.w * 40.));
  float speed = uTurns.y * 2. * r * uTurns.x * 2.9 / (r * r + uTurns.x * uTurns.x * 8.4);
  float turn = aFlight.y * 6.28319 + uTime * speed / r;
  float blur = speed * BLUR_S;
  float tumble = .5 + .5 * abs(sin(uTime * (1.4 + 3. * aFlight.w) + aFlight.w * 50.));
  float long_ = aPiece.x * mix(1., aPiece.y, 1. - tumble);
  float s = position.x * (long_ + blur) - .5 * (long_ + blur);
  vec3 p = flown(turn + s / r, r, up);
  vec3 q = flown(turn + (s + .4) / r, r, up + .03);
  vec4 here = projectionMatrix * viewMatrix * vec4(p, 1.);
  vec4 next = projectionMatrix * viewMatrix * vec4(q, 1.);
  vec2 way = wayOf(here, next);
  float wide = aPiece.x * aPiece.y * (.35 + .65 * tumble) * .5;
  float wide_ = max(pixelsOf(wide, here.w), 1.1) + 1.;
  here.xy += vec2(-way.y, way.x) * position.y * wide_ * uPixel * here.w;
  gl_Position = here.w < 2. ? vec4(0., 0., 2., 1.) : here;
  vAt = vec2(s, position.y * wide_);
  vShape = vec3(long_, blur, wide_ - 1.);
  vec3 to = p - cameraPosition;
  float far = length(to);
  vec3 tone = mix(vec3(.085, .07, .056), mix(vec3(.2, .16, .12), vec3(.5), step(.86, aPiece.w)), step(.6, aPiece.z));
  vec3 n = normalize(vec3(sin(uTime * 1.9 + aFlight.w * 9.), .7, cos(uTime * 1.3 + aFlight.w * 17.)));
  float shown = smoothstep(0., .1, life) * smoothstep(1., .75, life) * smoothstep(uTurns.w * 1.05, uTurns.w * .45, far);
  vTone = vec4(seen(tone * thingLight(p, n, .8), p), shown * smoothstep(16., 48., far));
}
`;

export const WHIRL_FRAGMENT = /* glsl */ `
varying vec2 vAt;
varying vec3 vShape;
varying vec4 vTone;
void main() {
  float reach = .5 * (vShape.x + vShape.y);
  float flat_ = .5 * abs(vShape.x - vShape.y);
  float peak = min(1., vShape.x / vShape.y);
  float along = clamp((reach - abs(vAt.x)) / max(reach - flat_, .01), 0., 1.) * peak;
  float across = smoothstep(vShape.z + 1., vShape.z * .55 - .5, abs(vAt.y));
  float share = along * across * vTone.a;
  if (share <= .01) discard;
  gl_FragColor = vec4(vTone.rgb * share, share);
}
`;
