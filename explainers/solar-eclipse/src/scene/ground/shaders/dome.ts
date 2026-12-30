import { STANDPOINT } from '../../../model';
import { SKY } from '../../../theme';
import { DRAWN_SUN } from '../constants';
import { TONES } from '../finishes';
import { AIR_GLSL, HORIZON_GLSL, TONE_GLSL } from './air';
import { f, toneOf } from './glsl';

export const DOME_VERTEX = /* glsl */ `
varying vec3 vWay;
varying vec2 vLens;
void main() {
  gl_Position = vec4(position.xy, 1., 1.);
  vLens = (position.xy + vec2(projectionMatrix[2][0], projectionMatrix[2][1])) / vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
  vWay = transpose(mat3(viewMatrix)) * vec3(vLens, -1.);
}
`;

const SUN_GLSL = /* glsl */ `
uniform vec3 uMoon;
uniform float uArc;
uniform float uGlare;
uniform float uDark;
const float DRAWN = ${f(DRAWN_SUN)};
const vec3 FACE = vec3(1., .975, .93);
vec2 onSun(vec3 way) {
  vec3 right = normalize(vec3(-uSun.z, 0., uSun.x));
  return vec2(dot(way, right), dot(way, cross(right, uSun))) / (dot(way, uSun) * DRAWN);
}
float openShare(vec2 p, float px) {
  float r = length(p);
  float along = dot(p, uMoon.xy) / max(r, 1e-4);
  float gap = uMoon.z * uMoon.z - dot(uMoon.xy, uMoon.xy) + along * along;
  float low = max(r - .5 * px, 0.);
  float high = min(r + .5 * px, 1.);
  float open = max(high - low, 0.);
  if (gap > 0.) {
    float half_ = sqrt(gap);
    open -= max(min(high, along + half_) - max(low, along - half_), 0.);
  }
  return clamp(open / px, 0., 1.);
}
float awayFromLight(vec2 p, out vec2 heart) {
  float far = length(uMoon.xy);
  vec2 axis = far > 1e-4 ? -uMoon.xy / far : vec2(0., 1.);
  heart = axis;
  vec2 q = vec2(dot(p, axis), abs(dot(p, vec2(-axis.y, axis.x))));
  float turn = atan(q.y, q.x);
  float r = length(q);
  float along = dot(p, uMoon.xy) / max(r, 1e-4);
  float gap = uMoon.z * uMoon.z - far * far + along * along;
  float inner = gap > 0. ? max(along + sqrt(gap), 0.) : 0.;
  if (turn < uArc) return max(max(r - 1., inner - r), 0.);
  return length(q - vec2(cos(uArc), sin(uArc)));
}
float streamer(float turn, float at, float wide, float r, float reach) {
  float off = abs(mod(turn - at + PI, 2. * PI) - PI);
  float narrow = wide * (.22 + .78 * exp(-(r - 1.) * 1.1));
  return exp(-pow(off / narrow, 2.)) * exp(-(r - 1.) / reach);
}
vec3 coronaAt(vec2 p) {
  float r = max(length(p), .2);
  if (r > 7.) return vec3(0.);
  float turn = atan(-p.x, p.y);
  float open = 1. - 1. / max(r, 1.);
  float bent = turn - .34 * sin(2. * (turn - .21)) * open + .05 * sin(turn * 5. + 1.) * open;
  float silk = textureLod(uNoise, vec2(bent * 1.43239, .05 * r), 0.).b * .5
    + textureLod(uNoise, vec2(bent * 3.34225, .035 * r + .4), 0.).b * .5;
  silk = smoothstep(.2, .8, silk);
  float rays = 1.5 * streamer(turn, 1.25, .42, r, 1.9) + 1.2 * streamer(turn, 2.2, .3, r, 1.3) + 1.7 * streamer(turn, 4.25, .46, r, 2.1)
    + 1. * streamer(turn, 5.3, .3, r, 1.2) + .4 * streamer(turn, .25, .16, r, .5) + .4 * streamer(turn, 3.35, .15, r, .5);
  float wide = .03 * pow(r, -2.5) * (.1 + 2.3 * rays) * mix(1., .55 + .9 * silk, .8);
  float close = .62 * pow(r, -7.5) * (.62 + .75 * rays + .22 * silk) + 1.9 * pow(r, -18.);
  return (wide + close) * smoothstep(7., 3., r) * vec3(.965, .985, 1.03);
}
float flameAt(float off, float wide) { return exp(-pow((mod(off + PI, 2. * PI) - PI) / wide, 2.)); }
vec3 pinkAt(vec2 p) {
  float r = length(p);
  float turn = atan(-p.x, p.y);
  float tall = .1 * flameAt(turn - 1.396, .06) + .13 * flameAt(turn - 3.49, .045) + .08 * flameAt(turn - 5.76, .07);
  return ${toneOf(TONES.pink)} * (1. - smoothstep(.02, .035 + tall, r - 1.)) * step(1., r + .02);
}
`;

const CLOUD_GLSL = /* glsl */ `
vec4 cloudAt(vec3 way) {
  float turn = atan(way.x, -way.z);
  if (way.y > .11 || turn < 1.95) return vec4(0.);
  vec2 at = vec2(turn * 2.1, way.y * 5.2);
  float lump = texture2D(uNoise, at).b * .62 + texture2D(uNoise, at * 3.1 + .3).b * .38;
  float band = smoothstep(.026, .04, way.y) * (1. - smoothstep(.045, .1, way.y));
  float where = smoothstep(.4, .6, texture2D(uNoise, vec2(turn * .31 + .46, .37)).b) * smoothstep(1.95, 2.1, turn);
  float thick = smoothstep(.56, .74, lump * (.55 + .45 * band) + .12 * where) * band * where;
  float lit = .55 + .45 * smoothstep(.03, .07, way.y + (lump - .5) * .06);
  return vec4(vec3(lit), thick * .85);
}
`;

const SEA_GLSL = /* glsl */ `
const float EYE = ${f(STANDPOINT.eyeM)};
const vec3 DEEP = ${toneOf(SKY.sea)};
vec3 seaAt(vec3 way, float down, vec2 ahead) {
  float far = 2. * EYE / (down + sqrt(max(down * down - 4. * CURVE * EYE, 0.)));
  vec2 spot = ahead * far;
  vec2 blown = vec2(uTime, uTime * .35);
  vec2 slope = (texture2D(uNoise, (spot * vec2(1., .42) - blown * .8) / 7.).rg - .5) * .26;
  slope += (texture2D(uNoise, (mat2(.94, .34, -.34, .94) * spot * vec2(1., .5) - blown * 1.7) / 26.).rg - .5) * .3;
  slope += (texture2D(uNoise, (mat2(.97, -.24, .24, .97) * spot * vec2(1., .38) - blown * 3.1) / 118.).rg - .5) * .2;
  float gusts = texture2D(uNoise, spot * vec2(.00021, .0005) + uTime * .0004).b;
  float gusts2 = texture2D(uNoise, spot * vec2(.0011, .0023) + .37).b;
  float rough = .7 + .9 * smoothstep(.3, .7, gusts * .65 + gusts2 * .35);
  slope *= rough;
  float lost = 1. - exp(-far / 260.);
  float spread = (.002 + .0115 * lost) * rough * rough;
  float sigma = sqrt(spread);
  vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
  float facing = max(-dot(way, n), 0.) + sigma * .55;
  float mirror = .02 + .98 * pow(1. - min(facing, 1.), 5.);
  vec3 back = reflect(way, n);
  back.y = abs(back.y) + sigma * .3;
  vec3 low = skyMap(normalize(back)).rgb;
  back.y += sigma * 1.6;
  vec3 high = skyMap(normalize(back)).rgb;
  vec3 light = mix(low, high, .42) * mirror;
  vec3 above = skyMap(vec3(0., 1., 0.)).rgb;
  light += DEEP * (uSunTone * uLeft * uSun.y / PI * .55 + above * .9) * (1. - mirror) * .5;
  vec3 half_ = normalize(uSun - way);
  vec2 miss = half_.xz / half_.y + slope;
  float glint = exp(-dot(miss, miss) / (2. * spread)) / (2. * PI * spread);
  float spark = texture2D(uNoise, spot * vec2(.9, .3) / (1. + far * .004) + uTime * vec2(.21, .13)).a;
  float twinkle = mix(1., 7. * pow(spark, 6.) * 4., .75);
  float bounce = .02 + .98 * pow(1. - max(dot(uSun, half_), 0.), 5.);
  light += uSunTone * uLeft * bounce * glint * twinkle * .6 / (4. * (max(-way.y, 0.) + .05) * pow(half_.y, 4.));
  float km = far * .001;
  return light * through(km) + airBefore(ahead, km);
}
`;

export const DOME_FRAGMENT = /* glsl */ `
varying vec3 vWay;
varying vec2 vLens;
uniform sampler2D uNoise;
uniform float uTime;
uniform float uSoftGlass;
${TONE_GLSL}
${AIR_GLSL}
${HORIZON_GLSL}
${SUN_GLSL}
${CLOUD_GLSL}
${SEA_GLSL}
vec3 skyAt(vec3 way) {
  vec4 air = skyMap(way);
  float c = dot(way, uSun);
  vec3 light = air.rgb + air.a * uSunTone * max(forward(c, .86) - .75 * forward(c, .5), 0.);
  vec4 cloud = cloudAt(way);
  vec3 lit = uSunTone * uLeft * .16 * cloud.rgb + skyMap(vec3(way.x, .25, way.z)).rgb * .9;
  return mix(light, mix(lit, light, .35), cloud.a);
}
void main() {
  vec3 way = normalize(vWay);
  float level = length(way.xz);
  vec2 ahead = way.xz / level;
  float down = -way.y / level;
  float edge = 2. * sqrt(CURVE * EYE);
  float blur = max(fwidth(down), 1e-5);
  float sea = smoothstep(-.6 * blur, .6 * blur, down - edge);
  vec3 light = vec3(0.);
  if (sea < 1.) light = skyAt(vec3(way.x, max(way.y, 0.), way.z));
  if (sea > 0.) light = mix(light, seaAt(way, max(down, edge), ahead), sea);
  vec3 filtered = vec3(0.);
  if (dot(way, uSun) > .8) {
    vec2 p = onSun(way);
    float px = max(length(vec2(dFdx(p.x), dFdy(p.y))), .004);
    float r = length(p);
    float open = openShare(p, px);
    float moon = 1. - smoothstep(-.6 * px, .6 * px, length(p - uMoon.xy) - uMoon.z);
    light *= 1. - .72 * moon * uDark;
    vec2 q = p - uMoon.xy * .5;
    light += coronaAt(p) * (1. - moon) * CORONA * (1. - sea) * uDark * uDark * (1. - .55 * smoothstep(0., .25, uGlare));
    light += pinkAt(p) * (1. - moon) * uDark * 2.4 / uGain;
    vec2 heart;
    float away = awayFromLight(p, heart);
    vec2 aside = p - heart;
    float turn = atan(aside.x, aside.y);
    float rays = textureLod(uNoise, vec2(turn * .31831, .11), 1.).b * textureLod(uNoise, vec2(turn * .1592, .63), 0.).a;
    float narrow = 1. - smoothstep(.12, .75, uArc);
    float star = pow(rays * 2., 5.) * exp(-away * 1.15) * narrow * 2.6 * (1. - .75 * moon);
    float glow = 1.6 * exp(-away * 5.) + 30. * narrow * exp(-away * 4.6) * (1. - .5 * moon) + .5 * exp(-away * 1.35) + .1 / (1. + away * away * .5) + star;
    light += FACE * (glow * uGlare * smoothstep(0., .3, 9. - away * .4) + open * 26.) / uGain * (1. - sea);
    float limb = sqrt(max(1. - min(r * r, 1.), 0.));
    filtered = ${toneOf(TONES.glasses)} * openShare(p, px) * (.62 + .38 * limb) + ${toneOf(TONES.glasses)} * .05 * exp(-away * 3.) * uGlare;
  }
  vec3 tone = seen(light);
  if (uGlasses > 0.) {
    float brow = vLens.y + .57 + .05 * cos(vLens.x * 3.2) + .16 * exp(-vLens.x * vLens.x * 26.);
    float card = 1. - smoothstep(-.035, .035, brow - .11);
    vec3 paper = ${toneOf(TONES.cardboard)} * (.05 + .1 * texture2D(uNoise, vLens * 2.).a) * uSoftGlass;
    tone += mix(filtered, paper, card) * uGlasses;
  }
  gl_FragColor = vec4(tone, 1.);
  #include <colorspace_fragment>
}
`;
