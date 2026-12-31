import { SNOW } from '../../../theme';
import { toneOf } from './glsl';
import { LIGHT_GLSL, SNOW_TONE } from './light';

export const TREE_VERTEX = /* glsl */ `
attribute vec4 aCard;
varying vec4 vCard;
varying float vFar;
void main() {
  vCard = aCard;
  vFar = distance(position, cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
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
vec2 boughs(vec2 at, float levels, float seed, float soft) {
  float side = at.x < 0. ? 0. : 1.;
  float out_ = abs(at.x);
  float slant = mix(.5, .95, chance(vec2(seed, 3.)));
  float curl = 1.6 * out_ * out_;
  float level = (at.y + slant * out_ - curl) * levels;
  float row = floor(level), part = level - row;
  float high = clamp(row / levels, 0., 1.);
  float lucky = chance(vec2(row + side * 71., seed));
  float reach = (side > .5 ? .225 : .115) * pow(1.01 - high, .72) * (.4 + .85 * lucky * lucky + .2 * lucky);
  reach *= smoothstep(-.02, .12, high);
  float along = out_ / max(reach, 1e-3);
  float needles = chance(floor(vec2(out_ * 150., level * 5.)) + seed);
  float thick = (.98 - .5 * along) * (.62 + .5 * needles) * step(along, .82 + .3 * needles);
  float cover = smoothstep(-soft, soft, thick * .5 - abs(part - .48));
  return vec2(cover, smoothstep(.05, .32, part - .48) * step(.22, along));
}
void main() {
  float seed = vCard.z;
  vec2 at = vCard.xy;
  at.x -= .02 * sin(at.y * 4.3 + seed) * at.y + .035 * at.y * at.y;
  float px = max(fwidth(vCard.y), 1e-4);
  float levels = 23. + floor(9. * chance(vec2(seed, 1.)));
  float soft = clamp(px * levels, .02, .5);
  vec2 first = boughs(at, levels, seed, soft);
  vec2 second = boughs(at + vec2(0., .37 / levels), levels * 1.31, seed + 13., soft);
  float trunk = smoothstep(px, -px, abs(at.x) - .011 * (1.05 - at.y)) * step(at.y, .995);
  float cover = max(max(first.x, second.x), trunk);
  if (cover < .5) discard;
  float white = max(first.x * first.y, second.x * second.y) * vCard.w * mix(.35, 1., step(at.x, .02));
  white *= smoothstep(.35, .6, chance(vec2(floor(at.y * levels * .5), seed + 5.)) + .25);
  vec3 light = mix(${toneOf(SNOW.spruce)} * 1.3, ${SNOW_TONE} * .62, white * .8) * litBy(normalize(vec3(-.2, .7, .7)));
  gl_FragColor = vec4(hazed(landFilm(light), vFar), 1.);
  #include <colorspace_fragment>
}
`;
