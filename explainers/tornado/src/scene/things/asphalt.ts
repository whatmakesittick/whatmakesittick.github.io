import { ROAD } from '../geometry/road';
import { f } from '../shaders/text';

export const ASPHALT_GLSL = /* glsl */ `
float lineAt(float off, float half_, float soft) { return smoothstep(half_ + soft, half_ - soft, abs(off)) * min(1., half_ / soft); }
vec3 asphalt(vec2 p, vec2 road, float far, float near) {
  vec4 chips = texture(uNoise, vec3(p * 1.9, .61));
  vec4 broad = wavy(p / 21.);
  vec4 stones = wavy(p / 1.7 + .3);
  float off = road.x;
  float worn = exp(-pow((abs(abs(off) - 1.85) - .8) / .42, 2.));
  vec3 tone = mix(vec3(.066, .056, .054), vec3(.1, .083, .079), broad.g) * (1. + near * ((chips.b - .45) * .9 + (stones.a - .5) * .9 + (stones.b - .45) * .5));
  tone *= 1. - .16 * worn;
  float soft = max(fwidth(off), .012);
  float long_ = max(fwidth(road.y), .01);
  float crack = smoothstep(.02 + long_, .0, abs(fract(road.y / 19. + (broad.r - .5) * .12) - .5) * 19.) * min(1., .03 / long_) * step(.35, broad.b);
  tone *= 1. - .6 * crack;
  float scuffed = .72 + .28 * smoothstep(.3, .6, chips.r);
  tone = mix(tone, vec3(.72, .71, .68), lineAt(abs(off) - ${f(ROAD.edge)}, .075, soft) * scuffed);
  float dash = smoothstep(.0, .02, .25 - abs(fract(road.y / 12.2) - .5));
  tone = mix(tone, vec3(.78, .47, .07), lineAt(off, .07, soft) * dash * scuffed);
  float shoulder = abs(off) - 4.45;
  float ribs = smoothstep(.35, .15, abs(shoulder)) * (.5 + .5 * sin(road.y * 20.9)) * smoothstep(60., 15., far);
  return tone * (1. - .45 * ribs);
}
`;
