import { LIGHT_GLSL } from './light';

export const DOME_VERTEX = /* glsl */ `
uniform mat4 uLensBack;
varying vec3 vWay;
varying vec2 vAt;
flat varying vec3 vGlow;
${LIGHT_GLSL}
void main() {
  vGlow = landFilm(uSky * .16);
  vAt = position.xy * .5 + .5;
  vWay = (uLensBack * vec4(position.xy, 0., 1.)).xyz;
  gl_Position = vec4(position.xy, .99999, 1.);
}
`;

export const DOME_FRAGMENT = /* glsl */ `
varying vec3 vWay;
varying vec2 vAt;
flat varying vec3 vGlow;
uniform sampler2D uPicture, uGlow, uNoise;
uniform vec2 uPictureSize;
uniform float uTime, uHush, uTops;
${LIGHT_GLSL}
vec3 smoothly(sampler2D from, vec2 at) {
#ifdef SMOOTH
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
float chance(float cell) {
  return fract(sin(cell * 91.7) * 4375.85);
}
float woodsAt(vec3 way) {
  float turn = atan(way.x, -way.z);
  float clump = texture2D(uNoise, vec2(turn * .9, .31)).b;
  float place = turn * 310.;
  float tree = chance(floor(place));
  float tip = tree * tree * (1. - abs(fract(place) * 2. - 1.));
  float high = .005 + .008 * smoothstep(.36, .62, clump) + .012 * tip * smoothstep(.3, .5, clump);
  float soft = max(fwidth(way.y), 1e-4) * .7;
  return smoothstep(high + soft, high - soft, way.y);
}
float cloudAt(vec3 way) {
  if (way.y > .24 || way.y < .03 || way.x > .12) return 0.;
  float turn = atan(way.x, -way.z);
  float west = smoothstep(.12, -.35, turn) * smoothstep(-2.2, -1.2, turn);
  float low = smoothstep(.03, .07, way.y) * smoothstep(.24, .1, way.y);
  if (west * low <= 0.) return 0.;
  float thin = texture2D(uNoise, vec2(turn * .35 + uTime * .0002, way.y * 2.6)).b + .4 * texture2D(uNoise, vec2(turn * 1.3, way.y * 9.)).b;
  return west * low * smoothstep(.68, .98, thin);
}
vec3 crowned(vec3 light, vec3 glow) {
  vec3 soft = mix(light, glow, .6);
  float hem = smoothstep(.6, .85, soft.b / max(soft.r, 1e-5));
  float top = smoothstep(.2, .86, soft.r / max(soft.r + soft.g, 1e-5)) * (1. - hem);
  vec3 green = vec3(min(light.r, .25 * light.g), light.gb);
  vec3 tone = mix(mix(green, unmixed(light), hem), soft.r * uTops * vec3(1., .1, .32), top);
  tone.b += 3.4 * top * (1. - top) * max(min(tone.r, tone.g) - tone.b, 0.);
  return tone;
}
void main() {
  vec3 way = normalize(vWay);
  float up = max(way.y, 0.);
  vec3 glow = texture2D(uGlow, vAt).rgb;
  vec3 light = crowned(smoothly(uPicture, vAt) + glow * .38, glow);
  light *= exp(-.075 / (up + .035));
  float full = max(max(light.r, light.g), light.b);
  vec3 aurora = eyed(exposed(light), full) * uHush;
  float clear = (1. - up) * (1. - up);
  float cloud = cloudAt(way);
  vec3 tone = skyTone(way.y) + vGlow * clear * clear * clear * clear;
  tone = 1. - (1. - tone) * (1. - aurora * (1. - .55 * cloud));
  if (cloud > 0.) tone = mix(tone, max(landFilm(uSky * .55 + uStarlight * .9), tone * .6), cloud * .5);
  if (way.y < .035) tone = mix(tone, landFilm(uSky * .02 + uStarlight * .06), woodsAt(way));
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  gl_FragColor = vec4(tone, 1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (grain - .5) / 255.;
}
`;
