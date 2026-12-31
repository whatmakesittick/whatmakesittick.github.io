import {
  FEEDER,
  FIRST_BUBBLES_M,
  FRAGMENTATION_M,
  MAIN,
  PIPE,
  UPPER,
  VENTS,
  toUnits,
} from '../../model';
import { MANTLE_ARROW } from '../../model';
import type { Body, Stretch } from '../../model';
import { ROCK } from '../../theme';
import { PIT_PROFILE } from '../geometry/pitProfile';
import {
  AIR_GLSL,
  FIRELIGHT_GLSL,
  FIRE_GLSL,
  LAND_GLSL,
  SCALE_GLSL,
  SEEN_GLSL,
  SKY_GLSL,
  UNIT_M,
  f,
  rgb,
  shown,
  vec,
} from './glsl';

const PIT_LAST = PIT_PROFILE.elevationsM.length - 1;

function bodyOf({ center, soaked, core }: Body): string {
  return `${vec(...center)}, ${vec(...soaked)}, ${vec(...core)}`;
}

function endsOf({ from, to }: Stretch): string {
  return `${vec(from[0], from[1])}, ${vec(to[0], to[1])}`;
}

export const BLOCK_VERTEX = /* glsl */ `
uniform float uCut;
uniform vec4 uBlock;
uniform vec2 uUp;
varying vec3 vAt;
varying vec3 vFace;
void main() {
  vec3 share = position + .5;
  vAt = vec3(mix(uBlock.x, uBlock.y, share.x), mix(uUp.x, uUp.y, share.y), mix(uBlock.z, uCut, share.z));
  vFace = normal;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
}
`;

const PIPE_GLSL = /* glsl */ `
float pipeShare(float depth) { return clamp((depth - ${f(toUnits(PIPE.straightM))}) / ${f(toUnits(PIPE.endM - PIPE.straightM))}, 0., 1.); }
float pipeX(float depth) {
  float s = pipeShare(depth);
  return ${f(PIPE.lean)} * s * s * (3. - 2. * s);
}
float pipeLean(float depth) {
  float s = pipeShare(depth);
  return ${f((PIPE.lean * 6) / toUnits(PIPE.endM - PIPE.straightM))} * s * (1. - s);
}
float pipeWide(float depth) { return mix(${f(PIPE.mouthRadius)}, ${f(PIPE.radius)}, smoothstep(0., ${f(toUnits(PIPE.mouthM))}, depth)); }
`;

const ROCK_GLSL = /* glsl */ `
uniform sampler2D uPit;
uniform float uFill;
uniform float uRising;
uniform float uRun;
${PIPE_GLSL}

struct Stone {
  vec3 tone;
  vec2 bump;
  float gloss;
};

float pitAt(float x) { return texture(uPit, vec2((x - ${f(toUnits(PIT_PROFILE.fromM))}) / ${f(toUnits(PIT_PROFILE.stepM) * PIT_LAST)} * ${f(PIT_LAST / (PIT_LAST + 1))} + ${f(0.5 / (PIT_LAST + 1))}, .5)).r; }

float lotOf(float id) { return fract(sin(id * 127.1 + 3.7) * 43758.5453); }

struct Bed {
  float id;
  float part;
  float tall;
};

Bed bedAt(float level, float pack) {
  float stack = level / pack + .8 * texture(uNoise, vec3(.31, level * .009, .77)).g;
  float id = floor(stack);
  float beds = floor(2.5 + 6.5 * pow(lotOf(id), 1.6));
  float inner = (stack - id) * beds;
  Bed bed;
  bed.id = id * 13. + floor(inner);
  bed.part = fract(inner);
  bed.tall = pack / beds;
  return bed;
}

Stone stoneAt(vec3 p, float depth, float pixel) {
  float deep = smoothstep(8., 50., depth);
  vec4 roll = texture(uNoise, p * vec3(.0062, .0035, .0062) + vec3(.3, .1, .6));
  vec4 wave = texture(uNoise, p * vec3(.021, .012, .021) + vec3(.7, .4, .2));
  vec4 lump = texture(uNoise, p * vec3(.075, .11, .075) + vec3(.1, .6, .9));
  vec4 grit = texture(uNoise, p * vec3(.42, .6, .42));
  float level = p.y + p.x * .035 + (roll.g - .5) * 9. + (wave.g - .5) * mix(2.2, 3.4, deep) + (lump.g - .5) * .5 + (grit.g - .5) * .16;
  level += (texture(uNoise, vec3(p.x * .027, p.y * .13, p.z * .027 + .3)).g - .5) * .95;
  Bed bed = bedAt(level, mix(6.4, 7.6, deep));
  float lot = lotOf(bed.id);
  float other = lotOf(bed.id + 71.);
  float seen_ = smoothstep(.5, .16, pixel / bed.tall);
  float rough = .1 + .16 * lump.a;
  float low = smoothstep(0., rough, bed.part);
  float high = smoothstep(1., 1. - rough * 1.6, bed.part);
  float body = low * high;
  float lobes = texture(uNoise, vec3(p.x * .055 + lot, level * .36, p.z * .055)).b;
  float lobed = smoothstep(.62, .4, other) * smoothstep(.2, .02, lobes) * body;
  float joints = texture(uNoise, vec3(p.x * .21 + other + (grit.g - .5) * .03, level * .035 + lot * 5., p.z * .21)).b;
  float jointed = smoothstep(.6, .9, other) * smoothstep(.16, .0, joints) * body;
  vec3 massive = mix(${rgb(ROCK.face)}, ${rgb(ROCK.layer)}, lot * lot);
  massive = mix(massive, ${rgb(ROCK.faceDeep)}, max(deep * .5, smoothstep(.5, .95, other) * .75));
  vec3 baked_ = mix(${rgb(ROCK.faceDeep)}, ${rgb(ROCK.warm)}, .22) * .7;
  vec3 rubble = mix(${rgb(ROCK.faceDeep)} * .5, baked_, smoothstep(.5, .85, lotOf(bed.id + 23.)) * (1. - .7 * deep) * smoothstep(.35, .65, wave.a));
  vec3 tone = mix(rubble, massive, mix(.62, body, seen_));
  tone *= 1. - max(.5 * jointed, .62 * lobed) * seen_;
  tone *= .42 + .85 * grit.a + .3 * lump.a;
  tone *= .72 + .62 * wave.r;
  float sheet = p.x + p.y * .16 + (wave.g - .5) * 2.4 + (lump.g - .5) * .5;
  float dike = floor(sheet / 7.3);
  float across_ = abs(fract(sheet / 7.3) - .2 - .6 * lotOf(dike)) * 7.3;
  float wide = .1 + .16 * lotOf(dike + 9.);
  float upTo = 6. + 26. * lotOf(dike + 31.);
  float dyke = smoothstep(wide + pixel, wide - pixel, across_) * step(.6, lotOf(dike + 57.)) * smoothstep(upTo, upTo + 1., depth) * min(1., wide / pixel);
  tone = mix(tone, mix(${rgb(ROCK.faceDeep)}, ${rgb(ROCK.layer)}, .5 * smoothstep(wide * .55, wide, across_)) * (.35 + .6 * grit.a), dyke * .75);
  Stone stone;
  stone.tone = tone * .84;
  stone.bump = vec2((grit.a - .5) * 1.1 + (lump.a - .5) * .8 - (jointed + lobed) * .4, ((1. - high) - (1. - low)) * .95 * seen_ + (grit.g - .5) * .8 + (lobes - .5) * .5 * (1. - dyke));
  stone.gloss = .25 + .5 * lump.g * body;
  return stone;
}

Stone filling(vec3 p, float depth, float over, vec4 broad) {
  float level = p.y + (broad.g - .5) * .5;
  vec4 lens = texture(uNoise, vec3(p.x * .05, level * .95, p.z * .05 + .4));
  vec4 thin = texture(uNoise, vec3(p.x * .16, level * 2.6, .3));
  vec4 grit = texture(uNoise, vec3(p.x * .7, level * 2., .8));
  float seam = smoothstep(.02, .22, lens.b);
  Stone stone;
  stone.tone = mix(${rgb(ROCK.crust)}, ${rgb(ROCK.crustOld)}, .05 + .3 * lens.g) * mix(.5, 1.1, seam) * (.6 + .8 * grit.a);
  stone.tone *= mix(.62, 1., smoothstep(0., .22, over));
  stone.bump = vec2(thin.a - .5, (seam - .7) * .8 + (thin.b - .4) * .6);
  stone.gloss = .7;
  return stone;
}

vec2 bodyAt(vec3 p, vec3 middle, vec3 soaked, vec3 core, vec4 broad) {
  vec3 q = p - middle;
  float bent = (broad.g - .5) * .6 + (broad.r - .5) * .3;
  return vec2(1. - smoothstep(.3, 1.28, length(q / soaked) + bent * .6), 1. - length(q / core) + bent * .8);
}

vec2 veinsAt(vec3 p, float hot) {
  vec4 a = texture(uNoise, p * .062 + vec3(.1, .7, .3));
  vec4 b = texture(uNoise, p * .19 + a.gar * .12 + vec3(.6, .2, .9));
  float wide = hot * hot;
  float large = 1. - smoothstep(.02 + .12 * wide, .05 + .3 * wide, a.b + (b.a - .5) * .12);
  float small = 1. - smoothstep(.02 + .16 * wide, .08 + .3 * wide, b.b);
  float seep = smoothstep(.62 - .34 * wide, .82 - .3 * wide, b.g);
  return vec2(max(large, small * smoothstep(.12, .55, hot)), seep * smoothstep(.3, .8, hot));
}

struct Melt {
  float heat;
  float glow;
};

void pour(inout Melt melt, float heat, float glow) {
  melt.heat = mix(melt.heat, max(melt.heat, heat), glow);
  melt.glow = max(melt.glow, glow);
}

Melt vesselAt(vec2 p, vec2 from, vec2 to, float radius, float pixel, float speed) {
  vec2 way = to - from;
  float long_ = length(way);
  way /= long_;
  vec2 q = p - from;
  float s = dot(q, way);
  float bend = sin(clamp(s / long_, 0., 1.) * 3.14159) * .55 + (texture(uNoise, vec3(s * .06, .3, .8)).g - .5) * .8;
  float aside = abs(dot(q, vec2(-way.y, way.x)) - bend);
  float wide = max(radius * (.8 + .5 * texture(uNoise, vec3(s * .11, .7, .1)).g), pixel * 1.2);
  float ends = smoothstep(-.4, .6, s) * smoothstep(-.4, .6, long_ - s);
  float beat = fract((s - aside * 1.3 - uTime * speed) / 4.6);
  float pulse = smoothstep(.45, .85, beat) * smoothstep(1., .93, beat);
  float body = (1. - smoothstep(wide - pixel, wide + pixel, aside)) * ends;
  float halo = exp(-max(aside - wide, 0.) * 1.6) * ends * .35;
  Melt melt;
  melt.heat = mix(.38, .5 + .5 * pulse, body);
  melt.glow = max(body * (.75 + .25 * pulse), halo * (.7 + .5 * pulse));
  return melt;
}

Melt conduitAt(vec2 p, float pixel, out float wall) {
  float depth = -p.y;
  float lean = pipeLean(depth);
  float aside = abs(p.x - pipeX(depth)) / sqrt(1. + lean * lean);
  float wide = max(pipeWide(depth), pixel * 1.15);
  float across = aside / wide;
  float in_ = (1. - smoothstep(wide - pixel * .7, wide + pixel * .7, aside)) * step(depth, 14.2);
  float round_ = sqrt(max(1. - across * across, 0.));
  float way = ${f(1.45)} * (1. - exp(-depth / 2.5)) - depth - uRun;
  float side = (p.x - pipeX(depth)) / wide;
  vec4 stream = texture(uNoise, vec3(side * .06, way * .16, .4));
  vec4 fleck = texture(uNoise, vec3(side * .21, way * .55, .7));
  float torn = smoothstep(${f(toUnits(FRAGMENTATION_M) + 0.12)}, ${f(toUnits(FRAGMENTATION_M) - 0.12)}, depth) * smoothstep(.5, 1., uRising);
  float foamy = smoothstep(${f(toUnits(FIRST_BUBBLES_M))}, ${f(toUnits(FRAGMENTATION_M))}, depth) * smoothstep(.1, .5, uRising);
  float awake = smoothstep(0., .9, uRising);
  float heat = mix(.24, .98, sqrt(awake)) * (.8 + .2 * round_) + (stream.g - .5) * .5 * awake + (fleck.a - .5) * .25 * awake;
  heat += foamy * .18 * smoothstep(.45, .7, fleck.r);
  heat = mix(heat, .35 + 1.25 * smoothstep(.42, .72, fleck.a * .6 + stream.g * .4), torn * .75);
  float halo = exp(-max(aside - wide, 0.) * 2.6) * (.12 + .4 * awake) * smoothstep(14.6, 12., depth) * step(0., depth);
  wall = (1. - smoothstep(wide * 1.05, wide * 1.35 + pixel, aside)) * (1. - in_) * step(depth, 14.);
  Melt melt;
  melt.heat = mix(.2 + .25 * awake, heat, in_);
  melt.glow = max(in_, halo);
  return melt;
}
`;

const [NORTH_X] = VENTS.north;

export const ROCK_FRAGMENT = /* glsl */ `
${SCALE_GLSL}
${AIR_GLSL}
${SKY_GLSL}
${LAND_GLSL}
${SEEN_GLSL}
${FIRE_GLSL}
${FIRELIGHT_GLSL}
${ROCK_GLSL}
varying vec3 vAt;
varying vec3 vFace;
void main() {
  float top = landAt(inBox(vAt.xz));
  float depth = top - vAt.y;
  float cover = clamp(depth / max(fwidth(depth), 1e-4) + .5, 0., 1.);
  if (cover < .1) discard;
  vec3 look = vAt - cameraPosition;
  float far = length(look);
  vec3 d = look / far;
  vec3 face = normalize(vFace);
  float pixel = max(length(fwidth(vAt)) * .7, 1e-4);
  vec3 p = vAt;
  p.y -= liftAt(vAt.xz) * smoothstep(-30., -1., vAt.y);
  vec4 broad = texture(uNoise, p * vec3(.021, .03, .021) + vec3(.3, .1, .6));
  Stone stone = stoneAt(p, depth, pixel);
  float front = step(.5, face.z);
  float floor_ = pitAt(p.x) + (broad.a - .5) * .1;
  float over = p.y - floor_;
  float filled = front * smoothstep(0., max(pixel, .03), over) * smoothstep(.0, .1, landAt(vec2(p.x, 0.)) - floor_);
  if (filled > 0.) {
    Stone young = filling(p, depth, over, broad);
    stone.tone = mix(stone.tone, young.tone, filled);
    stone.bump = mix(stone.bump, young.bump, filled);
  }
  vec3 slant = d / max(-dot(d, face), .3);
  Melt melt = Melt(0., 0.);
  float baked = 0.;
  float through = 1.;
  for (int layer = 0; layer < LAYERS; layer++) {
    float inward = float(layer) * (.35 + .25 * float(layer));
    vec3 q = p + slant * inward;
    vec4 bend = layer == 0 ? broad : texture(uNoise, q * vec3(.021, .03, .021) + vec3(.3, .1, .6));
    vec2 upper = bodyAt(q, ${vec(...UPPER.center)}, ${vec(...UPPER.soaked)}, ${vec(...UPPER.core)} * mix(.86, 1.08, uFill), bend);
    vec2 lower = bodyAt(q, ${bodyOf(MAIN)}, bend);
    float hot = max(upper.x * mix(.84, 1., uFill), lower.x);
    if (layer == 0) baked = hot;
    if (hot < .01) break;
    vec2 veins = veinsAt(q, hot);
    vec4 swirl = texture(uNoise, q * vec3(.11, .16, .11) + vec3(0., -uTime * .006, uTime * .004));
    float core = max(upper.y * mix(.8, 1., uFill), lower.y);
    float liquid = smoothstep(-.02, .2, core + (swirl.r - .5) * .35);
    float crystal = smoothstep(.62, .8, swirl.a) * (1. - smoothstep(.1, .6, core));
    float glow = max(liquid * (1. - .5 * crystal), max(veins.x, veins.y * .85) * smoothstep(.03, .5, hot));
    float heat = mix(.24 + .6 * hot, .84 + .34 * smoothstep(0., .8, core) + (swirl.g - .5) * .55, liquid);
    heat *= mix(.86, 1.02, lower.y > upper.y ? 1. : uFill);
    pour(melt, heat - .1 * float(layer), glow * through);
    through *= 1. - glow;
    through *= .62;
  }
  float wall = 0.;
  float onFace = front * smoothstep(1., .2, uCut);
  if (onFace > 0.) {
    Melt pipe = conduitAt(p.xy, pixel, wall);
    pour(melt, pipe.heat, pipe.glow * onFace);
    Melt feeder = vesselAt(p.xy, ${endsOf(FEEDER)}, .3, pixel, 1.1);
    pour(melt, feeder.heat, feeder.glow * onFace);
    Melt mantle = vesselAt(p.xy, ${vec(MANTLE_ARROW.from[0], MANTLE_ARROW.from[1] - 2)}, ${vec(MANTLE_ARROW.to[0], -43.5)}, .34, pixel, 1.1);
    pour(melt, mantle.heat, mantle.glow * onFace);
    vec2 fork = p.xy - vec2(${f(NORTH_X)} * (1. - smoothstep(0., 2.2, -p.y)), p.y);
    float branch = exp(-abs(fork.x) * 5.) * smoothstep(2.4, 1.8, -p.y) * smoothstep(0., .5, -p.y);
    pour(melt, .34, branch * .3 * uRising * onFace);
  }
  vec3 tone = stone.tone;
  tone = mix(tone, ${rgb(ROCK.warm)} * (.5 + 1. * stone.gloss), smoothstep(.02, .55, baked) * .8);
  tone = mix(tone, ${rgb(ROCK.hot)} * .8, smoothstep(.5, 1., baked) * .5);
  tone *= 1. - .6 * wall;
  vec3 across = abs(face.x) > .5 ? vec3(0., 0., 1.) : vec3(1., 0., 0.);
  vec3 n = normalize(face + across * stone.bump.x * .7 + vec3(0., stone.bump.y * .8, 0.));
  vec3 lamp = normalize(vec3(-.45, .62, .75));
  float shiny = pow(max(dot(n, normalize(lamp - d)), 0.), 22.) * stone.gloss;
  vec3 light = vec3(1., .93, .86) * (max(dot(n, lamp), 0.) * 1.15 + .16) + shiny * 1.6;
  light += uSunTone * max(dot(n, uSun), 0.) * .5 + uSkyTone * (.35 + .35 * n.y);
  light += fireOn(vAt * ${UNIT_M}, n, .3) * 3.;
  float near = exp(-length((p.xy - ${vec(UPPER.center[0], UPPER.center[1])}) / vec2(9., 8.))) * mix(.6, 1., uFill);
  near += exp(-length((p.xy - ${vec(MAIN.center[0], MAIN.center[1])}) / vec2(12., 11.))) * 1.2;
  light += vec3(1., .34, .1) * near * 5.5 * (.5 + .8 * max(n.y, 0.));
  vec3 color = seen(tone * light);
  color = mix(color, fireTone(melt.heat * 1.06), clamp(melt.glow, 0., 1.));
  color += vec3(.2, .05, .01) * baked * baked * (1. - melt.glow);
  float line = 1. - smoothstep(.6, 1.6, depth / max(fwidth(depth), 1e-4));
  float soil = smoothstep(.16, .02, depth);
  color = mix(color, color * .55, soil * (1. - line));
  color = mix(color, ${shown(ROCK.edge)}, line * .75);
  color = mix(color, skyAt(d), smoothstep(-52., -60.5, vAt.y) * .55);
  gl_FragColor = vec4(color, cover);
}
`;
