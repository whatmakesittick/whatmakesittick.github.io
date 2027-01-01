import { SKY } from '../../theme';
import { AIR_GLSL, SKY_GLSL, SKY_TURN, f, shown } from './glsl';

export const SKY_VERTEX = /* glsl */ `
uniform mat4 uUnproject;
uniform mat4 uCameraWorld;
varying vec3 vRay;
void main() {
  gl_Position = vec4(position.xy, 1., 1.);
  vec4 view = uUnproject * vec4(position.xy, 1., 1.);
  vRay = (uCameraWorld * vec4(view.xyz / view.w, 0.)).xyz;
}
`;

export const SKY_FRAGMENT = /* glsl */ `
${AIR_GLSL}
${SKY_GLSL}
uniform float uStars;
varying vec3 vRay;
float starsAt(vec3 d) {
  vec3 at = d * 190.;
  vec3 cell = floor(at);
  vec3 dice = fract(sin(vec3(dot(cell, vec3(12.99, 78.23, 37.72)), dot(cell, vec3(39.35, 11.14, 83.16)), dot(cell, vec3(73.16, 52.24, 9.15)))) * 43758.55);
  float far = length(at - cell - .25 - .5 * dice);
  float size = .06 + .16 * dice.x * dice.x;
  return step(.987, dice.z) * smoothstep(size, 0., far) * (.35 + .65 * dice.y);
}
vec3 smoothly(sampler2D sky, vec2 spot) {
  vec2 size = vec2(textureSize(sky, 0));
  vec2 at = spot * size - .5;
  vec2 part = fract(at);
  vec2 cell = at - part + .5;
  vec2 a = (1. - part) * (1. - part) * (1. - part) / 6.;
  vec2 b = (4. - 6. * part * part + 3. * part * part * part) / 6.;
  vec2 d = part * part * part / 6.;
  vec2 c = 1. - a - b - d;
  vec2 low = (cell - 1. + b / (a + b)) / size;
  vec2 high = (cell + 1. + d / (c + d)) / size;
  vec2 near = a + b;
  return near.y * (near.x * textureLod(sky, low, 0.).rgb + (1. - near.x) * textureLod(sky, vec2(high.x, low.y), 0.).rgb) + (1. - near.y) * (near.x * textureLod(sky, vec2(low.x, high.y), 0.).rgb + (1. - near.x) * textureLod(sky, high, 0.).rgb);
}
vec3 clouded(vec3 d) {
  vec2 drift = (texture(uNoise, vec3(d.xz * 1.9, d.y * 3.)).ga - .5) * .006 + (texture(uNoise, vec3(d.xz * 7., d.y * 9.)).ga - .5) * .0016;
  vec3 tone = vec3(0.);
  if (uSkies.x > 0.) tone += uSkies.x * skyLight(smoothly(uDaySky, skySpot(d, ${f(SKY_TURN.day)}) + drift * vec2(.5, 1.)));
  if (uSkies.y > 0.) tone += uSkies.y * skyLight(smoothly(uDuskSky, skySpot(d, ${f(SKY_TURN.dusk)}) + drift * vec2(.5, 1.)));
  return tone;
}
void main() {
  vec3 d = normalize(vRay);
  vec3 tone = openSky(d);
  tone += ${shown(SKY.star)} * starsAt(d) * uStars * smoothstep(0., .15, d.y);
  if (uHung > 0.) tone = mix(tone, clouded(d) + ${shown(SKY.star)} * starsAt(d) * uStars * .3 * smoothstep(0., .15, d.y), uHung);
  gl_FragColor = vec4(inTheRoom(tone, d), 1.);
}
`;
