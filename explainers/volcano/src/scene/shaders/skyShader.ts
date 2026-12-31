import { SKY } from '../../theme';
import { AIR_GLSL, GRAIN_GLSL, SKY_GLSL, shown } from './glsl';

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
${GRAIN_GLSL}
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
void main() {
  vec3 d = normalize(vRay);
  vec3 tone = skyAt(d);
  float veil = texture(uNoise, vec3(d.xz / (abs(d.y) + .22) * .05, .4)).g;
  tone += (veil - .5) * .05 * smoothstep(.02, .3, d.y) * (1. - uRoom) * (1. - uNight * .8);
  float disc = smoothstep(.99994, .99998, dot(d, uSun)) * step(0., d.y) * (1. - uRoom);
  tone = mix(tone, vec3(1., .97, .88), disc);
  tone += ${shown(SKY.star)} * starsAt(d) * uStars * smoothstep(0., .15, d.y) * (1. - uRoom);
  gl_FragColor = vec4(tone + grainAt(gl_FragCoord.xy) * 1.5, 1.);
}
`;
