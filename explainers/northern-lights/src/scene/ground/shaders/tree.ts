import { SNOW } from '../../../theme';
import { toneOf } from './glsl';
import { UPRIGHT_GLSL } from './upright';
import { LIGHT_GLSL, SNOW_TONE } from './light';

export const TREE_VERTEX = /* glsl */ `
attribute vec4 aCard;
varying vec4 vCard;
varying float vFar;
${UPRIGHT_GLSL}
void main() {
  vCard = aCard;
  vFar = distance(position, cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * vec4(upright(position), 1.);
}
`;

export const TREE_FRAGMENT = /* glsl */ `
varying vec4 vCard;
varying float vFar;
${LIGHT_GLSL}
float chance(vec2 cell) {
  vec3 p = fract(cell.xyx * vec3(.1031, .1030, .0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float lump(float at, float seed) {
  float cell = floor(at), part = at - cell;
  return mix(chance(vec2(cell, seed)), chance(vec2(cell + 1., seed)), part * part * (3. - 2. * part));
}
vec2 boughs(vec2 at, float levels, float seed, float soft) {
  float side = at.x < 0. ? 0. : 1.;
  float out_ = abs(at.x);
  float slant = mix(.42, .8, chance(vec2(seed, 3.))) * (1. + .14 * sin(at.y * 15. + seed + side * 2.));
  float curl = 1.6 * out_ * out_;
  float level = (at.y + slant * out_ - curl) * levels;
  float row = floor(level), part = level - row;
  float high = clamp(row / levels, 0., 1.);
  float lucky = chance(vec2(row + side * 71., seed));
  float lee = .22 * pow(1.01 - high, .9) * (1. + .35 * sin(high * 17. + seed));
  float wind = mix(.2, .035, smoothstep(.1, .24, high)) * pow(1.01 - high, .5);
  float reach = (side > .5 ? lee : wind) * (.5 + .6 * lucky);
  reach *= smoothstep(-.02, .12, high);
  float along = out_ / max(reach, 1e-3);
  float taper = sqrt(max(1. - along, 0.));
  float ragged = lump(out_ * 150. + lucky * 9., row + seed);
  float clump = lump(out_ * 44. + lucky * 17., row * 3. + seed);
  float hang = (.12 + .6 * clump + .14 * ragged) * taper * (1.2 - .6 * along);
  float over = .05 + (.06 + .2 * clump) * taper;
  float aside = part - .6;
  float cover = smoothstep(-soft, soft, min(over - aside, aside + hang)) * smoothstep(1.02, .94, along);
  return vec2(cover, smoothstep(-.09, .05, aside - .1 * ragged + .04) * step(.1, along));
}
void main() {
  float seed = vCard.z;
  vec2 at = vCard.xy;
  at.x -= (.012 * sin(at.y * 9. + seed) + .02 * sin(at.y * 4.3 + seed)) * at.y + .03 * at.y * at.y;
  float px = max(fwidth(vCard.y), 1e-4);
  float levels = 23. + floor(9. * chance(vec2(seed, 1.)));
  float soft = clamp(px * levels, .02, .5);
  vec2 first = boughs(at, levels, seed, soft);
  vec2 second = boughs(at + vec2(0., .37 / levels), levels * 1.31, seed + 13., soft);
#ifdef PLAIN
  vec2 third = vec2(0.);
#else
  vec2 third = boughs(at + vec2(0., .71 / levels), levels * .83, seed + 29., soft);
#endif
  float trunk = smoothstep(px, -px, abs(at.x) - .011 * (1.05 - at.y)) * step(at.y, .995);
  float cover = max(max(first.x, second.x), max(third.x, trunk));
#ifdef PLAIN
  if (cover < .5) discard;
#else
  if (cover < .04) discard;
#endif
  float white = max(max(first.x * first.y, second.x * second.y), third.x * third.y) * vCard.w * mix(.35, 1., step(at.x, .02));
  white *= mix(.5, 1., chance(vec2(floor(at.y * levels * .5), seed + 5.)));
  vec3 light = mix(${toneOf(SNOW.spruce)} * 1.3, ${SNOW_TONE} * .8, white * .85) * litBy(normalize(vec3(-.2, .7, .7)));
  gl_FragColor = vec4(hazed(landFilm(light), vFar), cover);
  #include <colorspace_fragment>
}
`;
