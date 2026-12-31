import { LIGHT_GLSL } from './light';

export const DOME_VERTEX = /* glsl */ `
uniform mat4 uLensBack;
varying vec3 vWay;
varying vec2 vAt;
void main() {
  vAt = position.xy * .5 + .5;
  vWay = (uLensBack * vec4(position.xy, 0., 1.)).xyz;
  gl_Position = vec4(position.xy, .99999, 1.);
}
`;

export const DOME_FRAGMENT = /* glsl */ `
varying vec3 vWay;
varying vec2 vAt;
uniform sampler2D uPicture, uGlow, uNoise;
uniform vec2 uPictureSize;
${LIGHT_GLSL}
vec3 smoothly(sampler2D from, vec2 at) {
#ifdef COARSE
  vec2 place = at * uPictureSize - .5;
  vec2 cell = floor(place), part = place - cell;
  vec2 low = part * (part * (.5 - part / 6.) - .5) + 1. / 6.;
  vec2 mid = part * part * (part * .5 - 1.) + 2. / 3.;
  vec2 high = part * (part * (.5 - part * .5) + .5) + 1. / 6.;
  vec2 top = part * part * part / 6.;
  vec2 first = low + mid, last = high + top;
  vec2 a = (cell - .5 + mid / first) / uPictureSize;
  vec2 b = (cell + 1.5 + top / last) / uPictureSize;
  return (texture2D(from, vec2(a.x, a.y)).rgb * first.x + texture2D(from, vec2(b.x, a.y)).rgb * last.x) * first.y
    + (texture2D(from, vec2(a.x, b.y)).rgb * first.x + texture2D(from, vec2(b.x, b.y)).rgb * last.x) * last.y;
#else
  return texture2D(from, at).rgb;
#endif
}
void main() {
  vec3 way = normalize(vWay);
  float up = max(way.y, 0.);
  vec3 light = smoothly(uPicture, vAt) + texture2D(uGlow, vAt).rgb * .38;
  light *= exp(-.075 / (up + .035));
  float full = max(max(light.r, light.g), light.b);
  vec3 aurora = eyed(auroraFilm(light), full);
  vec3 tone = skyTone(way.y);
  tone = 1. - (1. - tone) * (1. - aurora);
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor = vec4(tone, 1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (grain - .5) / 255.;
}
`;
