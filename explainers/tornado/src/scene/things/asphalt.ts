import { ROAD } from '../geometry/road';
import { f } from '../shaders/text';

export const ASPHALT_GLSL = /* glsl */ `
float lineAt(float off, float half_, float soft) { return smoothstep(half_ + soft, half_ - soft, abs(off)) * min(1., half_ / soft); }
float tossed(float n) { return fract(sin(n * 12.9898 + 4.1) * 43758.5453); }
vec3 mended(vec3 tone, vec2 road, float soft, float long_) {
  float cell = floor(road.y / 46.);
  float luck = tossed(cell);
  vec2 half_ = vec2(mix(.7, 1.75, tossed(cell + 7.)), mix(1.2, 7., luck * luck));
  vec2 middle = vec2(mix(-1., 1., step(.5, tossed(cell + 3.))) * (3.6 - half_.x), (cell + .25 + .5 * tossed(cell + 5.)) * 46.);
  vec2 in_ = half_ - abs(road - middle);
  float patch_ = smoothstep(-soft, soft, in_.x) * smoothstep(-long_, long_, in_.y) * step(.3, luck);
  float seam = patch_ * smoothstep(.05 + soft + long_, .0, min(in_.x, in_.y)) * min(1., .05 / (soft + long_));
  vec3 laid = mix(vec3(.047, .044, .046), vec3(.088, .078, .076), tossed(cell + 11.));
  return mix(tone, laid, patch_ * .75) * (1. - .55 * seam);
}
float cracked(vec2 road, float soft, float long_, vec4 broad, vec4 stones) {
  float wander = (broad.r - .5) * 2.6 + (stones.r - .5) * .5;
  float cell = floor((road.y + wander) / 8.5);
  float at = (fract((road.y + wander) / 8.5) - .25 - .5 * tossed(cell)) * 8.5;
  float across = lineAt(at, .03, long_) * step(.3, tossed(cell + 2.)) * smoothstep(-.4, .1, (tossed(cell + 9.) - .35) * 9. - road.x * mix(-1., 1., step(.5, tossed(cell + 4.))));
  float along = lineAt(road.x - .32 - wander * .07, .02, soft) * step(.44, broad.g);
  float track = lineAt(road.x + 2.55 + wander * .12, .018, soft) * step(.5, broad.b);
  return clamp(across + along + track, 0., 1.);
}
vec3 asphalt(vec2 p, vec2 road, float far, float near) {
  vec4 chips = texture(uNoise, vec3(p * 1.9, .61));
  vec4 broad = wavy(p / 21.);
  vec4 stones = wavy(p / 1.7 + .3);
  vec4 wide = wavy(vec2(road.x / 9., road.y / 70.) + .1);
  float off = road.x;
  float soft = max(fwidth(off), .012);
  float long_ = max(fwidth(road.y), .01);
  float worn = exp(-pow((abs(abs(off) - 1.85) - .8) / .42, 2.));
  float oiled = exp(-pow((abs(off) - 1.85) / .32, 2.));
  vec3 tone = mix(vec3(.068, .059, .057), vec3(.108, .091, .086), broad.g) * (.72 + .56 * wide.g);
  tone = mended(tone, road, soft, long_);
  tone *= 1. + near * ((chips.b - .45) * .9 + (stones.a - .5) * .7 + (stones.b - .45) * .4);
  tone *= 1. + .12 * worn - .15 * oiled * broad.b;
  tone = mix(tone, vec3(.022, .021, .022), .8 * cracked(road, soft, long_, broad, stones));
  float kept = smoothstep(.2, .46, chips.r * .6 + stones.g * .4 + (broad.b - .5) * .5) * mix(.55, .88, broad.r);
  tone = mix(tone, vec3(.5, .485, .445), lineAt(abs(off) - ${f(ROAD.edge)}, .07, soft) * mix(.72, kept, near));
  float dash = smoothstep(.0, .02, .25 - abs(fract(road.y / 12.2) - .5));
  tone = mix(tone, vec3(.5, .31, .08), lineAt(off, .07, soft) * dash * mix(.75, kept, near));
  float sandy = smoothstep(4.6, 5.3, abs(off) + (stones.g - .5) * .9 + (broad.g - .5) * .6);
  tone = mix(tone, vec3(.17, .14, .115) * (.7 + .6 * chips.b), sandy * .7);
  float shoulder = abs(off) - 4.45;
  float ribs = smoothstep(.22, .12, abs(shoulder)) * (.5 + .5 * sin(road.y * 20.9)) * smoothstep(60., 15., far);
  return tone * (1. - .38 * ribs * (1. - sandy));
}
`;
