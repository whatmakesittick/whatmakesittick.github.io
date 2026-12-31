import { LIGHT_GLSL } from './light';

export const STARS_VERTEX = /* glsl */ `
attribute vec3 aTint;
attribute vec2 aShine;
uniform float uDots, uTime, uTwinkle, uStarGain;
uniform sampler2D uPicture, uGlow;
varying vec3 vTint;
varying float vHeart;
void main() {
  vec4 place = modelMatrix * vec4(position, 1.);
  vec3 way = normalize(place.xyz);
  gl_Position = projectionMatrix * viewMatrix * place;
  vec2 at = gl_Position.xy / gl_Position.w * .5 + .5;
  vec3 behind = textureLod(uPicture, at, 0.).rgb + .4 * textureLod(uGlow, at, 0.).rgb;
  float veiled = 1. / (1. + 1.6 * max(behind.r, max(behind.g, behind.b)));
  float air = exp(-.03 / max(way.y + .012, .004));
  float beat = 1. + uTwinkle * .35 * (1. - way.y) * sin(uTime * (5. + aShine.y * 6.) + aShine.y * 80.);
  float light = aShine.x * veiled * air * beat * uStarGain;
  float size = 1.15 + 2.1 * smoothstep(.25, 3., light) + 1.4 * smoothstep(3., 12., light);
  vTint = aTint * min(light, 2.2) * smoothstep(-.002, .02, way.y);
  vHeart = size;
  gl_PointSize = (size + 1.) * uDots;
  if (light < .02 || way.y < 0.) gl_Position = vec4(2., 2., 2., 1.);
}
`;

export const STARS_FRAGMENT = /* glsl */ `
varying vec3 vTint;
varying float vHeart;
${LIGHT_GLSL}
void main() {
  float r = length(gl_PointCoord - .5) * (vHeart + 1.);
  float disc = smoothstep(vHeart * .5 + .45, vHeart * .5 - .55, r);
  vec3 tone = vTint * disc;
  gl_FragColor = vec4(mix(tone, vec3(dot(tone, LUMA)), .7 * uEye), 1.);
  #include <colorspace_fragment>
}
`;
